// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearStorage, PREFIX, readStorage, writeStorage } from "./storage";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("storage", () => {
  it("reads, writes and removes prefixed keys", () => {
    writeStorage("a", "1");
    expect(localStorage.getItem(`${PREFIX}a`)).toBe("1");
    expect(readStorage("a")).toBe("1");
    writeStorage("a", null);
    expect(readStorage("a")).toBeNull();
  });

  it("clears only the app's keys", () => {
    writeStorage("a", "1");
    localStorage.setItem("other", "x");
    clearStorage();
    expect(readStorage("a")).toBeNull();
    expect(localStorage.getItem("other")).toBe("x");
  });

  it("never throws when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    vi.spyOn(Storage.prototype, "key").mockImplementation(() => {
      throw new Error("blocked");
    });
    localStorage.setItem.bind(localStorage);
    expect(readStorage("a")).toBeNull();
    expect(() => writeStorage("a", "1")).not.toThrow();
    Object.defineProperty(localStorage, "length", { value: 1, configurable: true });
    expect(() => clearStorage()).not.toThrow();
    delete (localStorage as unknown as Record<string, unknown>).length;
  });
});
