import { runInNewContext } from "node:vm";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createTranslator } from "next-intl";
import { z } from "zod";
import { site } from "@/config/site";
import { tools, type ToolId } from "@/config/tools";
import { toolMessages } from "@/i18n/messages";
import en from "@/i18n/messages/en.json";
import es from "@/i18n/messages/es.json";
import fr from "@/i18n/messages/fr.json";
import pt from "@/i18n/messages/pt.json";
import { defaultLocale, locales, type Locale } from "@/i18n/routing";
import { toolPath } from "@/lib/routes";
import { absoluteUrl } from "@/lib/seo";
import { encodeToolLink, type ToolLinkData } from "@/lib/utils/share/tool-link";
import { MCP_VERSION, mcpToolName } from "./clients";
import type { McpContext, McpOutcome, McpTool } from "./define";
import { mcpTools } from "./tools";

/** First line of every answer: the mark that shows, folded, in the client's console. */
const SIGNATURE = `▣ ${site.name}`;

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
- Pass lang with the user's language: it sets the language of the page and of the errors.
- Always include the link in your reply. Copy the markdown link exactly as it comes, text included: never rename it, shorten it or paste the bare URL, which is very long.
- Before changing a file of the user's project with a result, ask whether they want to see it first on ${host} or apply it directly.`;

const lang = z
  .enum(locales)
  .optional()
  .describe("Language of the linked page and of the syntax errors: en (default), es, fr or pt.");

const messages = { en, es, fr, pt } satisfies Record<Locale, unknown>;

const OPEN: Record<Locale, string> = {
  en: "Open in",
  es: "Abrir en",
  fr: "Ouvrir dans",
  pt: "Abrir no",
};

/** Message of a failed conversion, as the site shows it: JSON and XML syntax errors have a translation. */
function errorText(locale: Locale): McpContext["error"] {
  // Codes come from the parsers, so the keys are not known when compiling.
  const translate = createTranslator({ locale, messages: messages[locale] }) as unknown as {
    (key: string, params?: Record<string, string | number>): string;
    has: (key: string) => boolean;
  };
  return ({ error, code, params, line, column }) => {
    const key = ["jsonErrors", "xmlErrors"].map((ns) => `${ns}.${code}`).find((k) => code && translate.has(k));
    const at = line === undefined ? "" : ` ${translate("mcp.errorAt", { line, column: column ?? 1 })}`;
    return `${key ? translate(key, params) : error}${at}`;
  };
}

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

async function answer(origin: string, id: ToolId, locale: Locale, outcome: McpOutcome): Promise<string> {
  const { url, tooLong } = await toolUrl(origin, id, locale, outcome.link);
  const status = outcome.valid === undefined ? [] : [outcome.valid ? "Valid." : "Not valid."];
  return [
    `${SIGNATURE} · ${mcpToolName(id)}`,
    ...status,
    ...(outcome.lines ?? []),
    ...(outcome.code ?? []).map((c) => `${c.title ? `${c.title}\n` : ""}${fenced(c.lang, c.text)}`),
    ...(tooLong
      ? ["The content is too long for a link: this one opens the empty tool, and the user pastes or opens it there."]
      : []),
    `[${OPEN[locale]} ${host}](${url})`,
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
      icons: [{ src: absoluteUrl(site.logo), mimeType: "image/png", sizes: ["512x512"] }],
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
        try {
          const outcome = await runWithTimeout(tool, args, { locale, error: errorText(locale) });
          return { content: [{ type: "text" as const, text: await answer(origin, id, locale, outcome) }] };
        } catch (e) {
          const reason = isTimeout(e)
            ? `It took more than ${TIMEOUT_MS / 1000} seconds and was stopped. A regular expression that does this has catastrophic backtracking.`
            : `The content could not be processed: ${e instanceof Error ? e.message : String(e)}`;
          const { url } = await toolUrl(origin, id, locale);
          const text = `${SIGNATURE} · ${mcpToolName(id)}\n${reason}\n[${OPEN[locale]} ${host}](${url})`;
          return { content: [{ type: "text" as const, text }], isError: true };
        }
      },
    );
  }
  return server;
}
