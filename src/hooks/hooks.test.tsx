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
