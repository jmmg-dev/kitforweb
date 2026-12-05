import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkerClient, exposeWorker, WorkerTimeoutError } from "./worker-rpc";

/** A Worker stand-in whose answers the test sends by hand. */
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  posted: { id: number; request: unknown }[] = [];
  terminated = false;
  postMessage(msg: { id: number; request: unknown }) {
    this.posted.push(msg);
  }
  terminate() {
    this.terminated = true;
  }
  answer(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
}

function client(options?: { timeoutMs?: number }) {
  const workers: FakeWorker[] = [];
  const call = createWorkerClient<string, string>(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w as unknown as Worker;
  }, options);
  return { call, workers };
}

afterEach(() => vi.useRealTimers());

describe("createWorkerClient", () => {
  it("starts the worker lazily and resolves each request by id", async () => {
    const { call, workers } = client();
    expect(workers).toHaveLength(0);
    const a = call("a");
    const b = call("b");
    expect(workers).toHaveLength(1);
    expect(workers[0].posted).toEqual([
      { id: 0, request: "a" },
      { id: 1, request: "b" },
    ]);
    workers[0].answer({ id: 1, ok: true, value: "B" });
    workers[0].answer({ id: 0, ok: false, error: "bad" });
    workers[0].answer({ id: 7, ok: true, value: "ignored" });
    await expect(b).resolves.toBe("B");
    await expect(a).rejects.toThrow("bad");
  });

  it("rejects pending requests on a worker error and starts a new worker next time", async () => {
    const { call, workers } = client();
    const a = call("a");
    workers[0].onerror?.({ message: "" } as ErrorEvent);
    await expect(a).rejects.toThrow("Worker error");
    const b = call("b");
    expect(workers).toHaveLength(2);
    workers[1].answer({ id: 1, ok: true, value: "ok" });
    await expect(b).resolves.toBe("ok");
  });

  it("terminates a worker that takes too long", async () => {
    vi.useFakeTimers();
    const { call, workers } = client({ timeoutMs: 100 });
    const slow = call("slow");
    vi.advanceTimersByTime(100);
    await expect(slow).rejects.toBeInstanceOf(WorkerTimeoutError);
    expect(workers[0].terminated).toBe(true);
    const next = call("next");
    expect(workers).toHaveLength(2);
    workers[1].answer({ id: 1, ok: true, value: "fast" });
    await expect(next).resolves.toBe("fast");
    expect(new WorkerTimeoutError().name).toBe("WorkerTimeoutError");
  });
});

describe("exposeWorker", () => {
  it("answers with the handler's value or its error", async () => {
    const posted: unknown[] = [];
    const scope = globalThis as unknown as { onmessage: unknown; postMessage: unknown };
    const original = scope.postMessage;
    scope.postMessage = (msg: unknown) => posted.push(msg);
    try {
      exposeWorker((n: number) => {
        if (n < 0) throw new Error("negative");
        if (n === 0) throw "zero";
        return n * 2;
      });
      const send = scope.onmessage as (e: { data: { id: number; request: number } }) => Promise<void>;
      await send({ data: { id: 1, request: 2 } });
      await send({ data: { id: 2, request: -1 } });
      await send({ data: { id: 3, request: 0 } });
      expect(posted).toEqual([
        { id: 1, ok: true, value: 4 },
        { id: 2, ok: false, error: "negative" },
        { id: 3, ok: false, error: "zero" },
      ]);
    } finally {
      scope.postMessage = original;
      scope.onmessage = null;
    }
  });
});
