"use client";

import { useCallback } from "react";
import { getTool, type ToolId } from "@/config/tools";
import { decodeShareState } from "@/lib/utils/share/hash";

/**
 * Opens a tool with the state carried in the URL fragment, which never reaches any server:
 * the links between tools (SQL to Mermaid, regex library) and the ones shared in the past.
 * Disabled for tools that are not `shareable` or are `sensitive`.
 */
export function useShareHash<T>(toolId: ToolId, guard: (v: unknown) => v is T) {
  const { shareable, sensitive } = getTool(toolId);
  const enabled = shareable && !sensitive;

  /** State present in the current URL hash, if any. Call during init. */
  const readInitial = useCallback((): T | null => {
    if (!enabled || typeof window === "undefined") return null;
    return decodeShareState(window.location.hash, guard);
  }, [enabled, guard]);

  return { enabled, readInitial };
}
