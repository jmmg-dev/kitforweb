import type { Metadata } from "next";
import Link from "next/link";
import { Geist, JetBrains_Mono } from "next/font/google";
import { NotFoundView } from "@/components/shared/not-found-view";
import { site } from "@/config/site";
import { defaultLocale, localeNames, locales } from "@/i18n/routing";
import en from "@/i18n/messages/en.json";
import { homePath } from "@/lib/routes";
import { layoutBootScript } from "@/lib/layout-prefs";
import { themeBootScript } from "@/lib/workspace-store";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"], display: "swap" });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: `404 · ${en.notFound.title} · ${site.name}`,
  robots: { index: false },
};

/**
 * Unmatched URLs outside any locale (the root layout lives in /[locale]): same design as the
 * localized 404, in English, without the IDE shell, plus links to the other languages.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" className={`dark ${geist.variable} ${jetbrainsMono.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* The theme the user chose (light or dark), before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript + layoutBootScript }} />
      </head>
      <body className="min-h-dvh bg-background text-foreground">
        <main className="grid min-h-dvh">
          <NotFoundView
            title={en.notFound.title}
            text={en.notFound.text}
            back={en.notFound.back}
            homeHref={homePath(defaultLocale)}
          >
            <ul className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
              {locales
                .filter((l) => l !== defaultLocale)
                .map((l) => (
                  <li key={l}>
                    <Link
                      href={homePath(l)}
                      hrefLang={l}
                      className="text-muted-foreground underline-offset-4 hover:text-accent-text hover:underline"
                    >
                      {localeNames[l]}
                    </Link>
                  </li>
                ))}
            </ul>
          </NotFoundView>
        </main>
      </body>
    </html>
  );
}
