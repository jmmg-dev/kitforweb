"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import type { ToolId } from "@/config/tools";
import { acceptLinked, toolLink } from "@/lib/tool-link";

/**
 * State of a tool option (mode, indentation, dialect…) that a link can set (`#data=…`, the ones
 * the MCP server returns). Like useState, but `field` is the option's name in the link and
 * `allowed` its valid values, when it is a closed list: anything else falls back to the default.
 */
export function useToolOption<T>(
  toolId: ToolId,
  field: string,
  fallback: T | (() => T),
  allowed?: readonly T[],
): [T, Dispatch<SetStateAction<T>>] {
  return useState<T>(() => {
    const base = typeof fallback === "function" ? (fallback as () => T)() : fallback;
    const data = toolLink.peek(toolId);
    return data && Object.hasOwn(data, field) ? acceptLinked(data[field], base, allowed) : base;
  });
}
