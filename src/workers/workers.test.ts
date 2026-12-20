import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SVG_OPTIONS } from "@/lib/utils/image/svg-optimize";

/** Loads a worker entry and sends it one request, as the page would. */
async function ask(entry: () => Promise<unknown>, request: unknown) {
  const scope = globalThis as unknown as { onmessage: unknown; postMessage: unknown };
  const postMessage = vi.fn();
  scope.postMessage = postMessage;
  vi.resetModules();
  await entry();
  await (scope.onmessage as (e: { data: unknown }) => Promise<void>)({ data: { id: 1, request } });
  return postMessage.mock.calls[0][0] as { id: number; ok: boolean; value?: unknown };
}

afterEach(() => {
  const scope = globalThis as unknown as { onmessage: unknown; postMessage: unknown };
  scope.onmessage = null;
  delete scope.postMessage;
});

describe("worker entries", () => {
  it("diffs text", async () => {
    const r = await ask(() => import("./diff.worker"), {
      left: "a",
      right: "b",
      ignoreWhitespace: false,
      ignoreCase: false,
    });
    expect(r).toMatchObject({ id: 1, ok: true });
    expect(r.value).toBeDefined();
  });

  it("tests regular expressions", async () => {
    const r = await ask(() => import("./regex.worker"), { source: "a", flags: "g", text: "aa", mode: "text" });
    expect(r).toMatchObject({ ok: true, value: { ok: true } });
  });

  it("optimises SVG", async () => {
    const r = await ask(() => import("./svgo.worker"), {
      svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      options: DEFAULT_SVG_OPTIONS,
    });
    expect(r).toMatchObject({ ok: true, value: { ok: true } });
  });

  // Loading quicktype takes seconds when the machine is busy with the rest of the suite.
  it("generates types with quicktype", { timeout: 30_000 }, async () => {
    const r = await ask(() => import("./quicktype.worker"), {
      json: '{"a":1}',
      target: "typescript",
      rootName: "Root",
    });
    expect(r).toMatchObject({ ok: true, value: { ok: true } });
  });
});
