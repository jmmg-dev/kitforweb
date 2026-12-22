import { NextResponse, type NextRequest } from "next/server";
import { preferredLocale } from "@/i18n/negotiate";

export const LOCALE_COOKIE = "NEXT_LOCALE";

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
  const locale = preferredLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
  const response = NextResponse.redirect(new URL(`/${locale}`, request.url), 307);
  response.headers.set("Vary", "Accept-Language, Cookie");
  return response;
}

export const config = {
  // "/" plus every path whose first segment is not a locale (keep in sync with i18n/routing),
  // leaving out the MCP server, Next.js internals, root files with an extension (icons, sitemap.xml,
  // robots.txt…) and the public/ folders (keep in sync). Deeper paths with a dot (/a/b.txt) must
  // still go through here: Next.js would answer them with its bare default 404.
  matcher: [
    "/",
    "/((?!(?:en|es|fr|pt)(?:/|$)|mcp$|_next/|_vercel/|__nextjs|(?:brand|examples|images)/|[^/]*\\.[^/]*$).+)",
  ],
};
