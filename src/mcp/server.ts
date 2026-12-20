import { runInNewContext } from "node:vm";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { site } from "@/config/site";
import { tools, type ToolId } from "@/config/tools";
import { toolMessages } from "@/i18n/messages";
import { defaultLocale, localeNames, locales, type Locale } from "@/i18n/routing";
import { toolPath } from "@/lib/routes";
import { absoluteUrl } from "@/lib/seo";
import { encodeToolLink, type ToolLinkData } from "@/lib/utils/share/tool-link";
import { MCP_VERSION, mcpToolName } from "./clients";
import { createContext } from "./context";
import type { McpContext, McpOutcome, McpTool } from "./define";
import { mcpTools } from "./tools";

/** Mark of the site in text: the prompt and the cursor of its logo. */
const SYMBOL = "❯▮";

/** First line of every answer, the one a client shows while it is folded: the site and the tool that ran. */
const signature = (id: ToolId) => `\`${SYMBOL} ${site.name} · ${mcpToolName(id)}\``;

/** A longer link breaks in some chats, and the assistant has to copy it character by character. */
const MAX_LINK = 8000;

/** Longest time a tool may compute. Stops a regular expression with catastrophic backtracking. */
const TIMEOUT_MS = 2000;

const host = new URL(site.url).host;

const INSTRUCTIONS = `${site.name} (${site.url}) is a set of web tools for developers. This server validates, formats, converts and generates the content those tools handle, with the same code as the site, and returns a link that opens the tool with the content already in it.

When to use it:
- The user asks to validate, format, compare, convert or generate something a tool covers (JSON, XML, YAML, CSV, SQL, regular expressions, Mermaid, curl, Docker...) → call that tool instead of doing it by hand: its result is calculated, not guessed.
- The user wants to see or edit the content in a visual way → call the tool and give them its link.
- Content to validate goes exactly as the user has it. Do not fix it before calling the tool.

Conversions: the "to" argument is the target format. From TypeScript models to JSON, call json_to_ts with to: "json". The link opens the page in that same direction.

Secrets: never send passwords, tokens, private keys or personal data. Replace them with placeholders. The tools that work with secrets only return their page, where the user writes them.

Rules:
- Pass lang with the user's language: the answer and the page it links to come in that language. If the list does not have it, pass en.
- Always include the link in your reply. Copy the markdown link exactly as it comes, text included: never rename it, shorten it or paste the bare URL, which is very long.
- Before changing a file of the user's project with a result, ask whether they want to see it first on ${host} or apply it directly.`;

const lang = z
  .enum(locales)
  .optional()
  .describe(
    `Language of the user, for the answer and the linked page: ${locales.map((l) => `${l} (${localeNames[l]})`).join(", ")}. Default: ${defaultLocale}.`,
  );

/** The page of a tool, with `data` in the fragment when there is any and it fits in a link. */
async function toolUrl(origin: string, id: ToolId, locale: Locale, data: ToolLinkData = {}) {
  const page = `${origin}${toolPath(id, locale)}`;
  if (!Object.keys(data).length) return { url: page, tooLong: false };
  const url = `${page}#${await encodeToolLink(data)}`;
  return url.length > MAX_LINK ? { url: page, tooLong: true } : { url, tooLong: false };
}

/** A fence longer than any run of backticks in the text, so Markdown inside does not close it. */
function fenced(lang: string, text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${lang}\n${text.replace(/\n$/, "")}\n${fence}`;
}

const pageLink = ({ t }: McpContext, url: string) => `[${t("open", { host })}](${url})`;

async function answer(origin: string, id: ToolId, context: McpContext, outcome: McpOutcome): Promise<string> {
  const { url, tooLong } = await toolUrl(origin, id, context.locale, outcome.link);
  const status = outcome.valid === undefined ? [] : [context.t(outcome.valid ? "valid" : "notValid")];
  return [
    signature(id),
    ...status,
    ...(outcome.lines ?? []),
    ...(outcome.code ?? []).map((c) => `${c.title ? `${c.title}\n` : ""}${fenced(c.lang, c.text)}`),
    ...(tooLong ? [context.t("tooLong")] : []),
    pageLink(context, url),
  ].join("\n");
}

/**
 * Runs a tool with a time limit. V8 can only interrupt code started through vm, even when, as
 * here, it is a function from outside: it is not a sandbox and nothing of the user's is executed.
 */
function runWithTimeout(tool: McpTool, args: Record<string, unknown>, context: McpContext) {
  return runInNewContext("run()", { run: () => tool.run(args, context) }, { timeout: TIMEOUT_MS }) as ReturnType<
    McpTool["run"]
  >;
}

const isTimeout = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && e.code === "ERR_SCRIPT_EXECUTION_TIMEOUT";

/**
 * One instance per request: the server is stateless. It offers the tools published on the site.
 * `origin` is the site its links lead to.
 */
export function createMcpServer(origin: string = site.url): McpServer {
  const server = new McpServer(
    {
      name: site.name,
      title: site.name,
      version: MCP_VERSION,
      websiteUrl: site.url,
      // The favicon of the site, in the formats a client may ask for.
      icons: [
        { src: absoluteUrl("/favicon.ico"), mimeType: "image/x-icon", sizes: ["16x16", "32x32", "48x48"] },
        { src: absoluteUrl("/icon.svg"), mimeType: "image/svg+xml", sizes: ["any"] },
        { src: absoluteUrl(site.logo), mimeType: "image/png", sizes: ["512x512"] },
      ],
    },
    { instructions: INSTRUCTIONS },
  );

  for (const { id } of tools) {
    const tool = mcpTools[id];
    server.registerTool(
      mcpToolName(id),
      {
        title: String(toolMessages(id, defaultLocale).name),
        description: tool.description,
        inputSchema: { ...tool.input, lang },
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      },
      async ({ lang: locale = defaultLocale, ...args }: Record<string, unknown> & { lang?: Locale }) => {
        const context = createContext(id, locale);
        try {
          const outcome = await runWithTimeout(tool, args, context);
          return { content: [{ type: "text" as const, text: await answer(origin, id, context, outcome) }] };
        } catch (e) {
          const reason = isTimeout(e)
            ? context.t("timeout", { seconds: TIMEOUT_MS / 1000 })
            : context.t("failed", { reason: e instanceof Error ? e.message : String(e) });
          const { url } = await toolUrl(origin, id, locale);
          const text = `${signature(id)}\n${reason}\n${pageLink(context, url)}`;
          return { content: [{ type: "text" as const, text }], isError: true };
        }
      },
    );
  }
  return server;
}
