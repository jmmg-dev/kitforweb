import { getTool, findToolBySlug, type ToolId } from "@/config/tools";
import { isLocale, type Locale } from "@/i18n/routing";

export const homePath = (locale: Locale) => `/${locale}`;
/** The "About the project" section at the end of the home page. */
export const aboutPath = (locale: Locale) => `/${locale}#about`;
/** The "Support my projects" section, last on the home page. */
export const supportPath = (locale: Locale) => `/${locale}#support`;
/** Page of the MCP server, with the same slug in every language: no tool can use it. */
export const MCP_SLUG = "mcp";
export const mcpPath = (locale: Locale) => `/${locale}/${MCP_SLUG}`;
export const toolPath = (id: ToolId, locale: Locale) => `/${locale}/${getTool(id).slugs[locale]}`;

/** Maps the current pathname to the equivalent page in another locale. */
export function switchLocalePath(pathname: string, target: Locale): string {
  const [, current, slug] = pathname.split("/");
  if (!current || !isLocale(current) || !slug) return homePath(target);
  if (slug === MCP_SLUG) return mcpPath(target);
  const tool = findToolBySlug(current, slug);
  return tool ? toolPath(tool.id, target) : homePath(target);
}

/** Returns the tool shown at `pathname`, if any. */
export function toolFromPath(pathname: string): ToolId | undefined {
  const [, locale, slug] = pathname.split("/");
  if (!locale || !isLocale(locale) || !slug) return undefined;
  return findToolBySlug(locale, slug)?.id;
}
