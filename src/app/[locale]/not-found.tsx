import { getLocale, getTranslations } from "next-intl/server";
import { NotFoundView } from "@/components/shared/not-found-view";
import { defaultLocale, isLocale } from "@/i18n/routing";
import { homePath } from "@/lib/routes";

/** Unknown page inside a locale: rendered in the IDE shell, in that language. */
export default async function NotFound() {
  const t = await getTranslations("notFound");
  const raw = await getLocale();
  const locale = isLocale(raw) ? raw : defaultLocale;
  return <NotFoundView title={t("title")} text={t("text")} back={t("back")} homeHref={homePath(locale)} />;
}
