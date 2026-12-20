import { describe, expect, it } from "vitest";
import { tools } from "@/config/tools";
import { toolMessages } from "@/i18n/messages";
import en from "@/i18n/messages/en.json";
import es from "@/i18n/messages/es.json";
import fr from "@/i18n/messages/fr.json";
import pt from "@/i18n/messages/pt.json";
import { locales } from "@/i18n/routing";
import { pageTitle } from "./seo";

const messages = { en, es, fr, pt };

/** What search engines show of each page: they cut titles at about 60 characters and descriptions at 160. */
describe.each(locales)("search result texts: %s", (locale) => {
  const { meta, mcp } = messages[locale];
  const pages = [
    { page: "home", title: meta.homeTitle, description: meta.description },
    { page: "mcp", title: mcp.metaTitle, description: mcp.metaDescription },
    ...tools.map(({ id }) => {
      const m = toolMessages(id, locale);
      return {
        page: id as string,
        title: (pageTitle(String(m.title)) as { absolute: string }).absolute,
        description: String(m.description),
      };
    }),
  ];

  it("fit without being cut", () => {
    const cut = pages.filter((p) => p.title.length > 60 || p.description.length > 160 || p.description.length < 70);
    expect(cut).toEqual([]);
  });

  it("are different on every page", () => {
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length);
  });
});
