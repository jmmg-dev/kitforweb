import { defaultLocale, isLocale, type Locale } from "./routing";

/** Picks the best supported locale from an Accept-Language header. */
function negotiate(header: string | null): Locale {
  if (!header) return defaultLocale;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { lang: tag.toLowerCase().split("-")[0], q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter((x) => x.lang && !Number.isNaN(x.q))
    .sort((a, b) => b.q - a.q);
  return ranked.map((x) => x.lang).find(isLocale) ?? defaultLocale;
}

/** Language for a visitor: the one chosen on the site (cookie), then the browser's. */
export const preferredLocale = (cookie: string | undefined, acceptLanguage: string | null): Locale =>
  cookie && isLocale(cookie) ? cookie : negotiate(acceptLanguage);
