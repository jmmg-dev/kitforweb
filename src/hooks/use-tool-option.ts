"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { ToolId } from "@/config/tools";
import { useShareField } from "@/lib/share-state";
import { acceptLinked, toolLink } from "@/lib/tool-link";

/**
 * State of a tool option (mode, indentation, dialect…) that a link can set (`#data=…`, the ones
 * the MCP server returns). Like useState, but `field` is the option's name in the link and
 * `allowed` its valid values, when it is a closed list: anything else falls back to the default.
 * The Share button puts the value in its link, through `share` when part of it must stay out.
 */
export function useToolOption<T>(
  toolId: ToolId,
  field: string,
  fallback: T | (() => T),
  allowed?: readonly T[],
  share?: (value: T) => unknown,
): [T, Dispatch<SetStateAction<T>>] {
  const state = useState<T>(() => {
    const base = typeof fallback === "function" ? (fallback as () => T)() : fallback;
    const data = toolLink.peek(toolId);
    return data && Object.hasOwn(data, field) ? acceptLinked(data[field], base, allowed) : base;
  });
  const [value] = state;
  // `share` is a module-level function, so the value is only transformed again when it changes.
  const shared = useMemo(() => (share ? share(value) : value), [share, value]);
  useShareField(toolId, field, shared);
  return state;
}
