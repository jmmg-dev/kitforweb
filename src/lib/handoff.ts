import type { ToolId } from "@/config/tools";
import type { DataKind } from "@/lib/utils/detect/detectors";

/**
 * In-memory hand-off of pasted content from the smart detector to a tool.
 * Content never travels through the URL (it may be a token or a secret).
 * The detected kind travels with it, so two-way tools open in the direction
 * that reads it (YAML opens "YAML → JSON", Base64 opens "decode").
 */
const pending = new Map<ToolId, { content: string; kind?: DataKind }>();

export const handoff = {
  put(toolId: ToolId, content: string, kind?: DataKind): void {
    pending.set(toolId, { content, kind });
  },
  /** Pending content for a tool. Pure, so it is safe in state initialisers. */
  peek(toolId: ToolId): string | undefined {
    return pending.get(toolId)?.content;
  },
  /** Kind the detector saw in the pending content, if any. Pure, like `peek`. */
  peekKind(toolId: ToolId): DataKind | undefined {
    return pending.get(toolId)?.kind;
  },
  clear(toolId: ToolId): void {
    pending.delete(toolId);
  },
};

/** Same hand-off for files (an image dropped on the detector), kept as the original File. */
const pendingFiles = new Map<ToolId, File>();

export const fileHandoff = {
  put(toolId: ToolId, file: File): void {
    pendingFiles.set(toolId, file);
  },
  /** Pending file for a tool. Pure, so it is safe in state initialisers. */
  peek(toolId: ToolId): File | undefined {
    return pendingFiles.get(toolId);
  },
  clear(toolId: ToolId): void {
    pendingFiles.delete(toolId);
  },
};
