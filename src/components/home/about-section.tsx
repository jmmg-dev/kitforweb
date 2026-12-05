import Image from "next/image";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/seo/json-ld";
import { site } from "@/config/site";
import { absoluteUrl } from "@/lib/seo";
import { authorLinks } from "./author-links";

/** Id of the section: the explorer, the palette and the old /about URL lead here. */
export const ABOUT_ID = "about";

const strong = (chunks: ReactNode) => <strong className="font-semibold text-foreground">{chunks}</strong>;

/** "About the project" card at the end of the home page: author on the left, the project on the right. */
export async function AboutSection() {
  const t = await getTranslations("about");

  return (
    <section
      id={ABOUT_ID}
      aria-labelledby="about-title"
      className="mt-14 scroll-mt-6 rounded-xl border bg-surface-1 p-6 md:p-10"
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Person",
          name: site.author.name,
          jobTitle: t("role"),
          url: site.author.portfolio,
          image: absoluteUrl(site.author.photo),
          sameAs: [site.author.linkedin, site.author.portfolio],
        }}
      />
      <div className="grid gap-8 md:grid-cols-[16rem_1fr] md:gap-12">
        <div className="flex flex-col items-center text-center md:w-fit md:items-start md:text-left">
          {/* The app icon and the photo, the same size and with the icon's corner radius (56/256). */}
          <div className="flex gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" aria-hidden width={112} height={112} className="size-24 md:size-28" />
            <Image
              src={site.author.photo}
              alt={site.author.name}
              width={112}
              height={112}
              className="size-24 rounded-[22%] object-cover md:size-28"
            />
          </div>
          <p className="mt-5 font-heading text-[15px] font-semibold whitespace-nowrap">{site.author.name}</p>
          <p className="mt-1 self-center font-mono text-sm text-accent-text">{t("role")}</p>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
            {authorLinks.map(({ href, label, Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener me"
                  className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-accent-text hover:underline"
                >
                  <Icon className="size-3.5" aria-hidden />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 id="about-title" className="font-heading text-2xl font-bold tracking-tight text-accent-text md:text-3xl">
            {t("title")}
          </h2>
          <div className="mt-5 space-y-4 text-base leading-8 text-muted-foreground">
            <p>{t.rich("p1", { b: strong })}</p>
            <p>{t.rich("p2", { b: strong })}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
