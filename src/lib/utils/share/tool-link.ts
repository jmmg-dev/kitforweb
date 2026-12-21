import { bytesToBase64 } from "@/lib/utils/encoding/base64";
import { base64UrlToBytes } from "@/lib/utils/encoding/base64url";
import { compressBytes, decompressBytes } from "@/lib/utils/encoding/gzip";

/**
 * Links that open a tool with its content and options set: `#data=<payload>`, what the MCP
 * server returns. The payload is the JSON of a ToolLinkData, compressed and in base64url.
 *
 * It travels in the URL fragment, which browsers never send to the server. "deflate" (zlib) ends
 * with a checksum, so a link that was cut or badly copied is detected instead of opened wrong.
 */
const PREFIX = "data=";

/** State of a tool by field name: the text of its editors and the value of its options. */
export type ToolLinkData = Record<string, unknown>;

/**
 * Longest link the MCP server and the Share button hand out: a longer one breaks in some chats
 * and apps, and an assistant has to copy it character by character.
 */
export const MAX_TOOL_LINK = 8000;

export const isToolLinkHash = (hash: string): boolean => hash.replace(/^#/, "").startsWith(PREFIX);

/** The fragment (without "#") that carries `data`. */
export async function encodeToolLink(data: ToolLinkData): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return PREFIX + bytesToBase64(await compressBytes(bytes, "deflate"), true);
}

/** The data of a fragment, or null when the link is damaged. */
export async function decodeToolLink(hash: string): Promise<ToolLinkData | null> {
  if (!isToolLinkHash(hash)) return null;
  try {
    const bytes = await decompressBytes(base64UrlToBytes(hash.replace(/^#/, "").slice(PREFIX.length)), "deflate");
    const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof data === "object" && data !== null && !Array.isArray(data) ? (data as ToolLinkData) : null;
  } catch {
    return null;
  }
}
