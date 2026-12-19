import type { ToolId } from "@/config/tools";
import { decodeToolLink, isToolLinkHash, type ToolLinkData } from "@/lib/utils/share/tool-link";

/** Content of the link each open tool was reached with. Read while the tool initialises its state. */
const linked = new Map<ToolId, ToolLinkData>();

export type ToolLinkStatus = "none" | "ready" | "damaged";

/**
 * Data that came in the URL (`#data=…`, see lib/utils/share/tool-link.ts). Decoding is
 * asynchronous, so ToolWorkspace calls `receive` before it mounts the tool.
 */
export const toolLink = {
  async receive(toolId: ToolId, hash: string): Promise<ToolLinkStatus> {
    const data = isToolLinkHash(hash) ? await decodeToolLink(hash) : undefined;
    if (data) linked.set(toolId, data);
    else linked.delete(toolId);
    return data ? "ready" : data === null ? "damaged" : "none";
  },
  /** Fields of the link the tool was opened with, if any. Pure, so it is safe in state initialisers. */
  peek(toolId: ToolId): ToolLinkData | undefined {
    return linked.get(toolId);
  },
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A linked value that can replace `fallback`: one of `allowed` when given, else a value of its
 * type; in an object, the known keys whose value has the type of the default one. Anyone can
 * write a link, so whatever does not fit is ignored.
 */
export function acceptLinked<T>(value: unknown, fallback: T, allowed?: readonly T[]): T {
  if (allowed) return allowed.includes(value as T) ? (value as T) : fallback;
  if (isPlainObject(fallback)) {
    if (!isPlainObject(value)) return fallback;
    const entries = Object.entries(fallback).map(([key, base]) => [
      key,
      Object.hasOwn(value, key) ? acceptLinked(value[key], base) : base,
    ]);
    return Object.fromEntries(entries) as T;
  }
  if (typeof value === "number" && !Number.isFinite(value)) return fallback;
  return typeof value === typeof fallback && !Array.isArray(value) && value !== null ? (value as T) : fallback;
}
