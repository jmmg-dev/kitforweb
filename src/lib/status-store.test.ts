import { describe, expect, it, vi } from "vitest";
import { statusStore } from "./status-store";

describe("status store", () => {
  it("keeps the focused editor's status and notifies subscribers", () => {
    const listener = vi.fn();
    const unsubscribe = statusStore.subscribe(listener);
    expect(statusStore.getServerSnapshot()).toBeNull();
    const status = { line: 1, column: 2, chars: 3, bytes: 3, kind: null };
    statusStore.set(status);
    expect(statusStore.getSnapshot()).toBe(status);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    statusStore.set(null);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(statusStore.getSnapshot()).toBeNull();
  });
});
