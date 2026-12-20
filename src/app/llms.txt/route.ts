import { site } from "@/config/site";
import { tools } from "@/config/tools";
import { toolMessages } from "@/i18n/messages";
import messages from "@/i18n/messages/en.json";
import { aboutPath, homePath, mcpPath, toolPath } from "@/lib/routes";
import { absoluteUrl } from "@/lib/seo";
import { MCP_URL } from "@/mcp/clients";

export const dynamic = "force-static";

/** https://llmstxt.org — a summary of the site for AI assistants. */
export function GET() {
  const toolLines = tools.map((tool) => {
    const m = toolMessages(tool.id, "en");
    return `- [${m.name}](${absoluteUrl(toolPath(tool.id, "en"))}): ${m.description}`;
  });

  const body = [
    `# ${site.name}`,
    "",
    `> ${messages.meta.description}`,
    "",
    "On the site, the privacy of the user's information is 100% secure: every tool runs on the user's machine, so it is safe to use with tokens, certificates or production data. Available in English, Spanish (/es), French (/fr) and Brazilian Portuguese (/pt).",
    "",
    "## MCP server",
    "",
    `AI assistants can run these tools through a remote MCP server (Streamable HTTP, no authentication): ${MCP_URL}. It validates, formats and converts the content and returns a link that opens the tool with it. Unlike the site, it processes what it receives on the server, without storing it. [How to install it](${absoluteUrl(mcpPath("en"))}).`,
    "",
    "## Tools",
    "",
    ...toolLines,
    "",
    "## About",
    "",
    `- [Home](${absoluteUrl(homePath("en"))})`,
    `- [About the project](${absoluteUrl(aboutPath("en"))})`,
    `- [Source code](${site.repository})`,
    "",
  ].join("\n");

  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
