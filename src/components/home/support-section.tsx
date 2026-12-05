import { Coffee, Heart, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { site } from "@/config/site";
import { cn } from "cn";

/** Id of the section: the heart in the tab bar, the explorer and the palette lead here. */
export const SUPPORT_ID = "support";

type MethodId = (typeof site.donationMethods)[number]["id"];

/** Icon of each payment method in site.donationMethods. */
const ICONS: Record<MethodId, LucideIcon> = { kofi: Coffee };

const button =
  "inline-flex h-10 w-full items-center justify-center gap-2 rounded-md px-5 text-sm font-medium transition-shadow sm:w-auto";

/**
 * "Support my projects": the last section of the home page. Plain links to each payment
 * method, no third-party widget or script.
 */
export async function SupportSection() {
  const t = await getTranslations("support");
  return (
    <section
      id={SUPPORT_ID}
      aria-labelledby="support-title"
      className="mt-8 scroll-mt-6 rounded-xl border bg-surface-1 p-6 text-center md:p-10"
    >
      <Heart className="support-heart mx-auto size-8 fill-current text-primary" aria-hidden />
      <h2 id="support-title" className="mt-4 font-heading text-2xl font-bold tracking-tight md:text-3xl">
        {t("title")}
      </h2>
      <p className="mx-auto mt-4 max-w-[60ch] text-base leading-7 text-pretty text-muted-foreground">{t("text")}</p>
      <p className="mt-3 text-base font-medium">{t("thanks")}</p>
      <ul className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        {site.donationMethods.map(({ id, url }, i) => {
          const Icon = ICONS[id];
          return (
            <li key={id} className="w-full sm:w-auto">
              <a
                href={url}
                target="_blank"
                rel="noopener"
                className={cn(
                  button,
                  i === 0
                    ? "bg-primary text-primary-foreground shadow-glow hover:shadow-glow-strong"
                    : "border bg-background hover:border-primary/60",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {t(id)}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
