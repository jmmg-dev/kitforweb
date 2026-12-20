import type { ToolDefinition } from "@/config/tools";

/**
 * Words that find a tool besides its name: the technical terms of the registry, the same in every
 * language, and the ones of the language, separated by commas in its messages.
 */
export function searchWords(tool: ToolDefinition, t: { (key: string): string; has: (key: string) => boolean }) {
  const key = `tools.${tool.id}.keywords`;
  return t.has(key) ? [...new Set([...tool.keywords, ...t(key).split(", ")])] : tool.keywords;
}
