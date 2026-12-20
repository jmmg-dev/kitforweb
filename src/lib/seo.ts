import type { Metadata } from "next";
import { site } from "@/config/site";
import { locales, localeTags, defaultLocale, type Locale } from "@/i18n/routing";

export const absoluteUrl = (path: string) => `${site.url}${path}`;

/** canonical + hreflang alternates (4 languages + x-default → English). */
export function alternates(locale: Locale, pathFor: (l: Locale) => string): Metadata["alternates"] {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[localeTags[l]] = absoluteUrl(pathFor(l));
  languages["x-default"] = absoluteUrl(pathFor(defaultLocale));
  return { canonical: absoluteUrl(pathFor(locale)), languages };
}

export const ogLocale: Record<Locale, string> = { en: "en_US", es: "es_ES", fr: "fr_FR", pt: "pt_BR" };

interface PageMeta {
  title: string;
  description: string;
  url: string;
  /** Alternative text of the social image: what it says, in the language of the page. */
  imageAlt: string;
}

/**
 * The image drawn by the `opengraph-image` or `twitter-image` file of the page. It is declared here,
 * and not left to Next.js, because the `alt` of those files cannot depend on the language.
 */
const socialImage = (pageUrl: string, file: "opengraph-image" | "twitter-image", alt: string) => [
  { url: `${pageUrl}/${file}`, width: 1200, height: 630, type: "image/png", alt },
];

/**
 * Full Open Graph object for a page. Metadata merges shallowly, so a page that
 * sets `openGraph` replaces the layout's: every page repeats the shared fields.
 */
export function openGraph(locale: Locale, { imageAlt, ...page }: PageMeta): Metadata["openGraph"] {
  return {
    ...page,
    images: socialImage(page.url, "opengraph-image", imageAlt),
    siteName: site.name,
    type: "website",
    locale: ogLocale[locale],
    alternateLocale: locales.filter((l) => l !== locale).map((l) => ogLocale[l]),
  };
}

/** Large card. */
export function twitter({ title, description, url, imageAlt }: PageMeta): Metadata["twitter"] {
  return { card: "summary_large_image", title, description, images: socialImage(url, "twitter-image", imageAlt) };
}

const TITLE_MAX = 60;

/** Adds the site name to a title only when it fits: Google cuts titles at about 60 characters. */
export function pageTitle(title: string): Metadata["title"] {
  const full = `${title} · ${site.name}`;
  return { absolute: full.length <= TITLE_MAX ? full : title };
}

/** The 512px logo as a schema.org ImageObject. */
export const logoImage = () => ({ "@type": "ImageObject", url: absoluteUrl(site.logo), width: 512, height: 512 });

/** Serialises JSON-LD safely for a <script> tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
