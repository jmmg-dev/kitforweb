import { Blob as NodeBlob } from "node:buffer";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { initialToolInput } from "@/hooks/use-tool-input";
import { useToolOption } from "@/hooks/use-tool-option";
import { handoff } from "./handoff";
import { acceptLinked, toolLink } from "./tool-link";
import { encodeToolLink } from "./utils/share/tool-link";

// The Blob of jsdom has no stream(), which the compression needs.
beforeAll(() => void vi.stubGlobal("Blob", NodeBlob));

afterEach(async () => {
  await toolLink.receive("base64", "");
  handoff.clear("base64");
});

describe("toolLink", () => {
  it("keeps the data of a link until the page opens without one", async () => {
    expect(await toolLink.receive("base64", `#${await encodeToolLink({ main: "x" })}`)).toBe("ready");
    expect(toolLink.peek("base64")).toEqual({ main: "x" });
    expect(await toolLink.receive("base64", "#data=broken")).toBe("damaged");
    expect(toolLink.peek("base64")).toBeUndefined();
    expect(await toolLink.receive("base64", "#about")).toBe("none");
  });
});

describe("acceptLinked", () => {
  it("ignores whatever does not fit the default value", () => {
    expect(acceptLinked("b", "a", ["a", "b"])).toBe("b");
    expect(acceptLinked("z", "a", ["a", "b"])).toBe("a");
    expect(acceptLinked(3, 1)).toBe(3);
    expect(acceptLinked("3", 1)).toBe(1);
    expect(acceptLinked(Number.NaN, 1)).toBe(1);
    expect(acceptLinked([1], { a: 1 })).toEqual({ a: 1 });
    expect(acceptLinked({ a: 2, b: "bad", extra: 1 }, { a: 1, b: true, c: "c" })).toEqual({ a: 2, b: true, c: "c" });
  });
});

describe("a tool opened with a link", () => {
  it("takes the linked options, and the defaults for the rest", async () => {
    await toolLink.receive("base64", await encodeToolLink({ mode: "decode", urlSafe: "bad" }));
    const mode = renderHook(() => useToolOption("base64", "mode", "encode", ["encode", "decode"]));
    expect(mode.result.current[0]).toBe("decode");
    act(() => mode.result.current[1]("encode"));
    expect(mode.result.current[0]).toBe("encode");
    expect(renderHook(() => useToolOption("base64", "urlSafe", false)).result.current[0]).toBe(false);
    expect(renderHook(() => useToolOption("base64", "other", () => 7)).result.current[0]).toBe(7);
  });

  it("puts the link before the content of the detector", async () => {
    await toolLink.receive("base64", await encodeToolLink({ main: "linked" }));
    handoff.put("base64", "detected");
    expect(initialToolInput("base64", "default")).toBe("linked");
    expect(initialToolInput("base64", "default", { field: "right" })).toBe("default");
  });
});
