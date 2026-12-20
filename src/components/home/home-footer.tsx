import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/shared/logo";
import { authorLinks } from "./author-links";

/**
 * Closing strip of the home page, under #support: the app icon and wordmark, the JMMG.dev
 * logo (blue on the light theme, green on the dark one), the author's links as icons and the
 * "Made with ♥" line.
 */
export async function HomeFooter() {
  const t = await getTranslations("nav");
  return (
    <footer className="mt-10 border-t pt-8">
      {/* Three columns with equal sides, so the JMMG.dev block sits on the page centre, over the line below. */}
      <div className="flex flex-col items-center gap-6 sm:grid sm:grid-cols-[1fr_auto_1fr]">
        <div className="flex items-center gap-3 sm:justify-self-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={32} height={32} className="size-8" />
          <Logo className="h-5 w-auto" />
        </div>
        <div className="flex items-center gap-5">
          <a href="https://jmmg.dev" target="_blank" rel="noopener" aria-label="JMMG.dev" className="rounded-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/jmmg-dev-light-bg.svg"
              loading="lazy"
              alt=""
              width={96}
              height={18}
              className="h-[18px] w-auto dark:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/jmmg-dev-dark-bg.svg"
              loading="lazy"
              alt=""
              width={96}
              height={18}
              className="hidden h-[18px] w-auto dark:block"
            />
          </a>
          {/* Same in every language; 2026 is the year the site was created, not the current one. */}
          <span className="text-xs text-muted-foreground">© 2026 JMMG.dev</span>
        </div>
        <ul className="flex items-center gap-1 sm:justify-self-end" aria-label={t("author")}>
          {authorLinks.map(({ href, label, Icon }) => (
            <li key={label}>
              <a
                href={href}
                target="_blank"
                rel="noopener me"
                aria-label={label}
                title={label}
                className="grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface-2 hover:text-accent-text"
              >
                <Icon className="size-4" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t.rich("madeWith", { heart: (chunks) => <span className="text-primary">{chunks}</span> })}
      </p>
    </footer>
  );
}
