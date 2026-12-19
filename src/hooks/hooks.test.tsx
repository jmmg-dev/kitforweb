import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handoff } from "@/lib/handoff";
import { workspaceActions } from "@/lib/workspace-store";
import { encodeShareState } from "@/lib/utils/share/hash";
import { WorkerTimeoutError } from "@/lib/worker-rpc";
import { useMediaQuery } from "./use-media-query";
import { useSettled } from "./use-settled";
import { useShareHash } from "./use-share-hash";
import { initialToolInput, useToolInput } from "./use-tool-input";

const runRegex = vi.hoisted(() => vi.fn());
vi.mock("@/lib/workers", () => ({ runRegexInWorker: runRegex }));

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), parse: vi.fn(), render: vi.fn() }));
vi.mock("mermaid", () => ({ default: mermaid }));

beforeEach(() => {
  localStorage.clear();
  workspaceActions.reset();
  window.location.hash = "";
});

afterEach(() => vi.useRealTimers());

describe("useSettled", () => {
  it("passes plain values through and waits for promises", async () => {
    const { result, rerender } = renderHook(({ v }) => useSettled(v), {
      initialProps: { v: 1 as number | Promise<number> },
    });
    expect(result.current).toEqual({ value: 1, pending: false });
    let resolve!: (n: number) => void;
    const p = new Promise<number>((r) => (resolve = r));
    rerender({ v: p });
    expect(result.current).toEqual({ value: undefined, pending: true });
    await act(async () => resolve(2));
    expect(result.current).toEqual({ value: 2, pending: false });
  });

  it("ignores a promise replaced before it settles", async () => {
    let resolveOld!: (n: number) => void;
    const old = new Promise<number>((r) => (resolveOld = r));
    const { result, rerender } = renderHook(({ v }) => useSettled(v), { initialProps: { v: old } });
    rerender({ v: Promise.resolve(5) });
    await waitFor(() => expect(result.current.value).toBe(5));
    await act(async () => resolveOld(1));
    expect(result.current.value).toBe(5);
  });
});

describe("useShareHash", () => {
  const isState = (v: unknown): v is { a: number } => typeof v === "object" && v !== null && "a" in v;

  it("reads and writes state in the URL fragment of shareable tools", () => {
    window.location.hash = encodeShareState({ a: 1 });
    const { result } = renderHook(() => useShareHash("regex-tester", isState));
    expect(result.current.enabled).toBe(true);
    expect(result.current.readInitial()).toEqual({ a: 1 });
    const link = result.current.createLink({ a: 2 });
    expect(link).toContain(`#${encodeShareState({ a: 2 })}`);
    expect(window.location.hash).toBe(`#${encodeShareState({ a: 2 })}`);
  });

  it("is disabled for sensitive or not shareable tools", () => {
    window.location.hash = encodeShareState({ a: 1 });
    expect(renderHook(() => useShareHash("jwt-decoder", isState)).result.current.readInitial()).toBeNull();
    expect(renderHook(() => useShareHash("base64", isState)).result.current.enabled).toBe(false);
  });
});

describe("tool input", () => {
  it("prefers handed-off content, then the initial value, then storage, then the fallback", () => {
    handoff.put("base64", "handed");
    expect(initialToolInput("base64", "fb", { initial: () => "init" })).toBe("handed");
    expect(initialToolInput("base64", "fb", { field: "other", initial: () => "init" })).toBe("init");
    handoff.clear("base64");
    localStorage.setItem("kfw:input:base64:main", "stored");
    expect(initialToolInput("base64", "fb", { initial: () => null })).toBe("stored");
    expect(initialToolInput("jwt-decoder", "fb")).toBe("fb");
    workspaceActions.setPersistInputs(false);
    expect(initialToolInput("base64", "fb")).toBe("fb");
  });

  it("persists the input after a pause and forgets it when persistence is off", () => {
    vi.useFakeTimers();
    handoff.put("base64", "x");
    const { result } = renderHook(() => useToolInput("base64", "start"));
    expect(handoff.peek("base64")).toBeUndefined();
    act(() => result.current[1]("typed"));
    act(() => vi.advanceTimersByTime(300));
    expect(localStorage.getItem("kfw:input:base64:main")).toBe("typed");
    act(() => workspaceActions.setPersistInputs(false));
    expect(localStorage.getItem("kfw:input:base64:main")).toBeNull();
  });

  it("never stores sensitive tools", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToolInput("jwt-decoder", "", { field: "token" }));
    act(() => result.current[1]("secret"));
    act(() => vi.advanceTimersByTime(300));
    expect(localStorage.getItem("kfw:input:jwt-decoder:token")).toBeNull();
  });
});

describe("useMediaQuery", () => {
  it("follows the media query and its changes", () => {
    let listener: (() => void) | undefined;
    let matches = false;
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          media: query,
          get matches() {
            return matches;
          },
          addEventListener: (_: string, l: () => void) => (listener = l),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    const { result, unmount } = renderHook(() => useMediaQuery("(min-width: 1px)"));
    expect(result.current).toBe(false);
    matches = true;
    act(() => listener?.());
    expect(result.current).toBe(true);
    unmount();
  });
});

describe("useRegexTest", () => {
  it("runs the pattern in the worker and reports timeouts and errors", async () => {
    const { useRegexTest } = await import("./use-regex-test");
    runRegex.mockResolvedValueOnce({ ok: true, matches: [] });
    const { result, rerender } = renderHook(({ s }) => useRegexTest(s, "g", "abc", "text"), {
      initialProps: { s: "a" },
    });
    await waitFor(() => expect(result.current.result).toEqual({ ok: true, matches: [] }));
    expect(runRegex).toHaveBeenCalledWith({ source: "a", flags: "g", text: "abc", mode: "text" });

    runRegex.mockRejectedValueOnce(new WorkerTimeoutError());
    rerender({ s: "(a+)+$" });
    await waitFor(() => expect(result.current.result).toEqual({ ok: false, error: "timeout" }));

    runRegex.mockRejectedValueOnce(new Error("broken"));
    rerender({ s: "b" });
    await waitFor(() => expect(result.current.result).toEqual({ ok: false, error: "Error: broken" }));

    rerender({ s: "" });
    await waitFor(() => expect(result.current.result).toBeUndefined());
  });
});

describe("useMermaid", () => {
  it("renders diagrams with the site theme and keeps the last SVG on errors", async () => {
    const { useMermaid } = await import("./use-mermaid");
    mermaid.parse.mockResolvedValue(true);
    mermaid.render.mockResolvedValue({ svg: "<svg>ok</svg>" });
    const { result, rerender } = renderHook(({ code }) => useMermaid(code), {
      initialProps: { code: "graph TD; A-->B" },
    });
    await waitFor(() => expect(result.current).toEqual({ svg: "<svg>ok</svg>", error: null }));
    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ theme: "dark", securityLevel: "strict" }),
    );
    expect(document.getElementById("mermaid-sandbox")).not.toBeNull();

    mermaid.parse.mockRejectedValueOnce(new Error("Parse error"));
    const leftover = document.createElement("div");
    leftover.id = `dmmd-x`;
    rerender({ code: "graph TD; A-->" });
    await waitFor(() => expect(result.current).toEqual({ svg: "<svg>ok</svg>", error: "Parse error" }));

    mermaid.parse.mockRejectedValueOnce("odd");
    rerender({ code: "graph" });
    await waitFor(() => expect(result.current.error).toBe("odd"));

    act(() => workspaceActions.setTheme("light"));
    rerender({ code: "   " });
    await waitFor(() => expect(result.current).toEqual({ svg: "", error: null }));
    expect(mermaid.initialize).toHaveBeenLastCalledWith(expect.objectContaining({ theme: "default" }));
  });
});

/** A tiny ER diagram shaped like Mermaid's: hand-drawn outlines, rows and dividers. */
const ER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 4 100.4 80.2" style="max-width: 100.4px;">' +
  '<g class="nodes"><g class="node default" id="t1" transform="translate(50.3, 40.6)">' +
  '<g class="outer-path"><path d="M-40 -30 L40 -30 L40 30 L-40 30" fill="#111"/>' +
  '<path d="M-40 -30 C0 -30 0 -30 40 -30" fill="none" stroke="#999"/></g>' +
  '<g class="row-rect-odd"><path d="M-40 -10 L40 -10 L40 10 L-40 10" fill="#222"/>' +
  '<path d="M-40 -10 C0 -10 40 -10 40 -10" fill="none" stroke="#999"/></g>' +
  '<g class="row-rect-even"><path d="M-40 -30 L40 -30 L40 -10 L-40 -10" fill="#333"/></g>' +
  '<g class="divider"><path d="M0 -10 C0 0 0 0 0 30" fill="none"/><path d="M0.4 -10 C0 0 0 0 0.2 30" fill="none"/></g>' +
  '<g class="divider"><path d="M-40 5 L40 5.3" fill="none"/></g><g class="divider"></g>' +
  '<g class="label name"><text>t1</text></g></g>' +
  '<g class="node default"><g class="outer-path"><path d="M0 0" fill="none"/></g></g></g>' +
  '<g class="edgeLabel"><g class="label"><g><rect class="background" style="stroke: none"/></g></g></g></svg>';

describe("flattenErTables", () => {
  it("redraws Mermaid's ER tables like the panel: one rounded border and thin lines on the pixel grid", async () => {
    const { flattenErTables } = await import("./use-mermaid");
    const doc = new DOMParser().parseFromString(flattenErTables(ER_SVG, "#272e38", 8, "#121921"), "image/svg+xml");
    const svg = doc.documentElement;
    // Whole pixels, so the diagram is drawn at scale 1
    expect(svg.getAttribute("viewBox")).toBe("4 4 101 81");
    expect(svg.getAttribute("style")).toBe("max-width: 101px;");
    const table = doc.getElementById("t1")!;
    // The hand-drawn outlines are gone; the fills stay, clipped to the rounded shape
    expect(
      table.querySelectorAll('[class*="row-rect"] > path[fill="none"], .outer-path > path[fill="none"]'),
    ).toHaveLength(0);
    expect(table.querySelector("clipPath#t1-clip rect")!.getAttribute("rx")).toBe("8");
    expect(table.querySelector(".outer-path")!.getAttribute("clip-path")).toBe("url(#t1-clip)");
    // The border: the table's box, its edges in the middle of a pixel (50.3 - 4 = 46.3 → 6.5)
    const border = table.lastElementChild!;
    expect(border.tagName).toBe("rect");
    expect(border.getAttribute("style")).toBe("fill:none;stroke:#272e38;stroke-width:0.5px");
    expect(Number(border.getAttribute("x")) + 46.3).toBeCloseTo(6.5);
    expect(Number(border.getAttribute("y")) + 36.6).toBeCloseTo(6.5);
    // A line above the second row only (the first row starts at the top edge)
    expect(table.querySelectorAll(".row-rect-odd > path")[1].getAttribute("d")).toMatch(/^M-39\.[78]\d* .+H/);
    expect(table.querySelectorAll(".row-rect-even > path")).toHaveLength(1);
    // Dividers become single straight lines, vertical or horizontal
    const dividers = table.querySelectorAll(".divider > path");
    expect(dividers).toHaveLength(2);
    expect(dividers[0].getAttribute("d")).toContain("V");
    expect(dividers[1].getAttribute("d")).toContain("H");
    // Relationship labels on the table colour
    expect(doc.querySelector(".edgeLabel rect")!.getAttribute("style")).toBe("stroke:none;fill:#121921");
  });

  it("leaves other diagrams, broken SVG and labels without a colour alone", async () => {
    const { flattenErTables } = await import("./use-mermaid");
    const flow = '<svg xmlns="http://www.w3.org/2000/svg"><g class="node"><rect/></g></svg>';
    expect(flattenErTables(flow, "#000", 8)).toBe(flow);
    expect(flattenErTables("<svg><g>", "#000", 8)).toBe("<svg><g>");
    const noView = ER_SVG.replace(/ viewBox="[^"]+"/, "");
    const out = flattenErTables(noView, "#000", 8);
    expect(out).not.toContain("viewBox");
    expect(out).toContain('style="stroke: none"');
  });
});

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const parse = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml");

describe("tidyStates", () => {
  it("centers the text of short states and closes the double line of composite ones", async () => {
    const { tidyStates } = await import("./use-mermaid");
    const doc = parse(
      tidyStates(
        `<svg ${NS}><g class="node statediagram-state"><rect class="label-container"/>` +
          '<g class="label" transform="translate(-12, -8)"><text>A</text></g></g>' +
          '<g class="node statediagram-state"><circle/></g>' +
          '<g class="statediagram-cluster"><g><rect class="outer" x="10" y="20" width="100" height="80"/></g>' +
          '<g class="cluster-label" transform="translate(40, 18)"/><rect class="inner" x="10" y="41" width="100" height="55"/></g>' +
          '<g class="statediagram-cluster"/></svg>',
        "#123456",
      ),
    );
    const label = doc.querySelector("g.label")!;
    expect(label.getAttribute("transform")).toBe("translate(0, -8)");
    expect(label.querySelector("text")!.getAttribute("style")).toBe("text-anchor:middle");
    expect(doc.querySelector("rect.inner")).toBeNull();
    // The body goes down to the bottom of the border (20 + 80), with rounded corners
    const body = doc.querySelector("path.inner")!;
    expect(body.getAttribute("d")).toContain("M10 41H110V95");
    expect(body.nextElementSibling!.getAttribute("style")).toContain("stroke:#123456");
    const [x, y] = doc
      .querySelector(".cluster-label")!
      .getAttribute("transform")!
      .match(/-?[\d.]+/g)!
      .map(Number);
    expect(x).toBe(40);
    expect(y).toBeCloseTo(20.1);
  });

  it("leaves other diagrams and broken SVG alone", async () => {
    const { tidyStates } = await import("./use-mermaid");
    expect(tidyStates(`<svg ${NS}/>`, "#000")).toBe(`<svg ${NS}/>`);
    expect(tidyStates("<svg><g>", "#000")).toBe("<svg><g>");
  });
});

describe("tidyPie", () => {
  it("turns the percentages of thin slices along the slice, never upside down", async () => {
    const { tidyPie } = await import("./use-mermaid");
    const label = (at: string, text: string) => `<text class="slice" transform="${at}">${text}</text>`;
    const doc = parse(
      tidyPie(
        `<svg ${NS}><circle class="pieCircle"/>` +
          label("translate(50,50)", "40%") +
          label("translate(0,-80)", "3%") +
          label("translate(-80,0)", "1%") +
          label("", "1%") +
          "</svg>",
      ),
    );
    const [wide, thin, left, unplaced] = [...doc.querySelectorAll("text")];
    expect(wide.getAttribute("transform")).toBe("translate(50,50)");
    expect(thin.getAttribute("transform")).toBe("translate(0,-80) rotate(-90.0)");
    expect(thin.hasAttribute("style")).toBe(false);
    expect(left.getAttribute("transform")).toBe("translate(-80,0) rotate(360.0)");
    expect(left.getAttribute("style")).toContain("font-size:10px");
    expect(unplaced.hasAttribute("dy")).toBe(false);
  });

  it("leaves other diagrams and broken SVG alone", async () => {
    const { tidyPie } = await import("./use-mermaid");
    expect(tidyPie("<svg/>")).toBe("<svg/>");
    expect(tidyPie('<svg><g class="pieCircle">')).toBe('<svg><g class="pieCircle">');
  });
});

describe("useMermaid with the site colours", () => {
  afterEach(() => vi.restoreAllMocks());

  it("passes the theme colours to Mermaid and flattens ER tables", async () => {
    const ctx = {
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillStyle: "",
      getImageData: () => ({ data: [18, 25, 33, 255] }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const { useMermaid } = await import("./use-mermaid");
    mermaid.parse.mockResolvedValue(true);
    mermaid.render.mockResolvedValue({ svg: ER_SVG });
    act(() => workspaceActions.setTheme("dark"));
    const { result, rerender } = renderHook(({ code }) => useMermaid(code), { initialProps: { code: "erDiagram" } });
    await waitFor(() => expect(result.current.svg).toContain("t1-clip"));
    expect(result.current.svg).toContain("fill:#121921");
    expect(mermaid.initialize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        theme: "base",
        fontFamily: expect.stringContaining("system-ui"),
        themeVariables: expect.objectContaining({
          darkMode: true,
          nodeBorder: "#121921",
          lineColor: "#121921",
          dropShadow: "",
          useGradient: false,
          strokeWidth: 1,
        }),
      }),
    );
    // In light mode the labels keep Mermaid's own background
    act(() => workspaceActions.setTheme("light"));
    rerender({ code: "erDiagram " });
    await waitFor(() =>
      expect(mermaid.initialize).toHaveBeenLastCalledWith(
        expect.objectContaining({ themeVariables: expect.objectContaining({ darkMode: false }) }),
      ),
    );
    await waitFor(() => expect(result.current.svg).toContain("stroke: none"));
  });
});
