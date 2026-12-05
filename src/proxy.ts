import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, locales, type Locale } from "@/i18n/routing";

export const LOCALE_COOKIE = "NEXT_LOCALE";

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
  return (
    ranked.map((x) => x.lang).find((lang): lang is Locale => (locales as readonly string[]).includes(lang)) ??
    defaultLocale
  );
}

/**
 * Language redirect happens ONLY on "/". Internal pages are never redirected,
 * so every URL is stable for crawlers.
 *
 * Any other path that gets here does not start with a locale. Unknown pages inside a locale
 * render on demand (localized not-found), so without this they would enter the [locale]
 * layout with an invalid locale. Rewriting to a single non-locale segment lets the layout's
 * dynamicParams = false answer with the global 404 page.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname !== "/") {
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }
  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = cookie && isLocale(cookie) ? cookie : negotiate(request.headers.get("accept-language"));
  const response = NextResponse.redirect(new URL(`/${locale}`, request.url), 307);
  response.headers.set("Vary", "Accept-Language, Cookie");
  return response;
}

export const config = {
  // "/" plus every path whose first segment is not a locale (keep in sync with i18n/routing),
  // leaving out Next.js internals and files with an extension (icons, sitemap.xml, robots.txt…).
  matcher: ["/", "/((?!(?:en|es|fr|pt)(?:/|$)|_next/|_vercel/|.*\\..*).+)"],
};
