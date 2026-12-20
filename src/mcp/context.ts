import { createTranslator, type AbstractIntlMessages } from "next-intl";
import type { ToolId } from "@/config/tools";
import { toolMessages } from "@/i18n/messages";
import en from "@/i18n/messages/en.json";
import es from "@/i18n/messages/es.json";
import fr from "@/i18n/messages/fr.json";
import pt from "@/i18n/messages/pt.json";
import type { Locale } from "@/i18n/routing";
import { translated, type Translator } from "@/lib/utils/convert/result";
import type { McpContext } from "./define";
import { mcpMessages } from "./messages";

const siteMessages = { en, es, fr, pt } satisfies Record<Locale, AbstractIntlMessages>;

// Many keys come from the parsers, so they are not known when compiling.
const translator = (locale: Locale, messages: AbstractIntlMessages, namespace?: string) =>
  createTranslator({ locale, messages, namespace }) as unknown as Translator;

/** What the tool `id` needs to answer in a language: the texts of its page and the ones of the server. */
export function createContext(id: ToolId, locale: Locale): McpContext {
  const shared = (namespace: string) => translator(locale, siteMessages[locale], namespace);
  const codes = ["jsonErrors", "xmlErrors", "inputErrors"].map(shared);
  return {
    locale,
    t: translator(locale, mcpMessages[locale]),
    page: translator(locale, toolMessages(id, locale)),
    shared,
    text: (message) => translated(message, codes),
    error({ error, code, params, line, column }) {
      const at = line === undefined ? "" : ` ${shared("mcp")("errorAt", { line, column: column ?? 1 })}`;
      return `${translated({ text: error, code, params }, codes)}${at}`;
    },
  };
}
