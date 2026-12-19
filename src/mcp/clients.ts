import { site } from "@/config/site";

export const MCP_VERSION = "1.0.0";

/** Address of the server: what users add to their AI assistant. */
export const MCP_URL = `${site.url}/mcp`;

/** How to add the server to each client, shown on the MCP page. Texts in the messages: mcp.clients.<id>. */
export const MCP_CLIENTS = [
  { id: "claudeCode", label: "bash", code: `claude mcp add --transport http ${site.name} ${MCP_URL}` },
  { id: "claude", label: "URL", code: MCP_URL },
  { id: "cursor", label: "mcp.json", code: JSON.stringify({ mcpServers: { [site.name]: { url: MCP_URL } } }, null, 2) },
  {
    id: "vscode",
    label: ".vscode/mcp.json",
    code: JSON.stringify({ servers: { [site.name]: { type: "http", url: MCP_URL } } }, null, 2),
  },
] as const;

/** Name of a tool in the MCP: its id with underscores, the form every client accepts. */
export const mcpToolName = (id: string) => id.replaceAll("-", "_");
