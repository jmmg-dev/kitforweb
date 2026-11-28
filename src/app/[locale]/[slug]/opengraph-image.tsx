import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { site } from "@/config/site";
import { findToolBySlug, tools } from "@/config/tools";
import { defaultLocale, isLocale, locales } from "@/i18n/routing";
import { ogImage, ogSize } from "@/lib/og";

export const size = ogSize;
export const contentType = "image/png";
export const alt = site.name;

export function generateStaticParams() {
  return locales.flatMap((locale) => tools.map((tool) => ({ locale, slug: tool.slugs[locale] })));
}

export default async function Image({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: raw, slug } = await params;
  const locale = isLocale(raw) ? raw : defaultLocale;
  const tool = findToolBySlug(locale, slug);
  // Unknown or unreleased tool (commented out of the registry): no social image either.
  if (!isLocale(raw) || !tool) notFound();
  const t = await getTranslations({ locale, namespace: "tools" });
  return ogImage({ title: t(`${tool.id}.name`), subtitle: t(`${tool.id}.short`) });
}
