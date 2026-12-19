import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { preferredLocale } from "@/i18n/negotiate";
import { mcpPath } from "@/lib/routes";
import { MAX_KB } from "@/mcp/define";
import { createMcpServer } from "@/mcp/server";

/**
 * Remote MCP server (Streamable HTTP, stateless): one server and transport per request.
 * CORS is open so browser-based MCP clients can connect; nothing is stored or logged.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
  "Cache-Control": "no-store",
};

const MAX_BYTES = MAX_KB * 1024;

const rpcError = (status: number, code: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ jsonrpc: "2.0", id: null, error: { code, message } }, { status, headers: { ...CORS, ...headers } });

/** The body, or null when it is over the limit. Reads it whole: Content-Length can be missing or wrong. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return null;
  const bytes = await request.arrayBuffer();
  return bytes.byteLength > MAX_BYTES ? null : new TextDecoder().decode(bytes);
}

export async function POST(request: Request) {
  const body = await readBody(request);
  if (body === null) return rpcError(413, -32600, `Request too large (max ${MAX_KB} KB)`);
  // In development the links lead to the local site, whose changes are not published yet.
  const origin = process.env.NODE_ENV === "development" ? new URL(request.url).origin : undefined;
  const server = createMcpServer(origin);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(
      new Request(request.url, { method: "POST", headers: request.headers, body }),
    );
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(CORS)) headers.set(name, value);
    return new Response(response.body, { status: response.status, headers });
  } finally {
    await server.close();
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** A browser opening /mcp lands on the page that explains how to install the server. */
export function GET(request: Request) {
  if ((request.headers.get("accept") ?? "").includes("text/html")) {
    const cookie = /(?:^|;\s*)NEXT_LOCALE=(\w+)/.exec(request.headers.get("cookie") ?? "")?.[1];
    const locale = preferredLocale(cookie, request.headers.get("accept-language"));
    return new Response(null, {
      status: 302,
      headers: { Location: mcpPath(locale), Vary: "Accept, Accept-Language, Cookie" },
    });
  }
  return rpcError(405, -32000, "Method not allowed: this MCP server only accepts POST.", { Allow: "POST, OPTIONS" });
}
