"use client";

import { useEffect } from "react";
import { getTool, type ToolId } from "@/config/tools";
import type { ToolLinkData } from "@/lib/utils/share/tool-link";

/**
 * What the Share button puts in the link (`#data=…`): the same fields a link sets when it opens
 * the tool. useToolInput and useToolOption register their value here, so a shared link opens the
 * tool exactly as it was. Sensitive tools never register anything.
 */
const fields = new Map<ToolId, Map<string, unknown>>();

/** Part of the view a link cannot carry (a loaded file, a logo), keyed by its message in `common`. */
export interface ShareNotice {
  message: string;
  /** The link would open something else: nothing is shared until it is removed. */
  blocks: boolean;
}
const notices = new Map<ToolId, Map<string, ShareNotice>>();

function entry<T>(store: Map<ToolId, Map<string, T>>, toolId: ToolId): Map<string, T> {
  let map = store.get(toolId);
  if (!map) store.set(toolId, (map = new Map()));
  return map;
}

/** Puts `value` in the link the Share button builds, under `field`, while the component is mounted. */
export function useShareField(toolId: ToolId, field: string, value: unknown): void {
  useEffect(() => {
    if (getTool(toolId).sensitive) return;
    const map = entry(fields, toolId);
    map.set(field, value);
    return () => {
      if (map.get(field) === value) map.delete(field);
    };
  }, [toolId, field, value]);
}

/** Tells the Share button about something on screen the link leaves out; `null` when there is none. */
export function useShareNotice(toolId: ToolId, notice: ShareNotice | null): void {
  const message = notice?.message;
  const blocks = notice?.blocks ?? false;
  useEffect(() => {
    if (!message) return;
    const map = entry(notices, toolId);
    map.set(message, { message, blocks });
    return () => {
      map.delete(message);
    };
  }, [toolId, message, blocks]);
}

export const shareState = {
  /** The fields to encode in the link and what it leaves out. */
  collect(toolId: ToolId): { data: ToolLinkData; notices: ShareNotice[] } {
    return {
      data: Object.fromEntries(fields.get(toolId) ?? []),
      notices: [...(notices.get(toolId)?.values() ?? [])],
    };
  },
};
