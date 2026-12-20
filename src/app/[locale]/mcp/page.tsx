import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, CircleCheck, Link2, ShieldAlert, Terminal } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { JsonLd } from "@/components/seo/json-ld";
import { CodeCopyButton } from "@/components/shared/copy-button";
import { site } from "@/config/site";
import { groupedTools, tools } from "@/config/tools";
import { isLocale, localeTags } from "@/i18n/routing";
import { homePath, mcpPath, toolPath } from "@/lib/routes";
import { absoluteUrl, alternates, logoImage, openGraph, twitter } from "@/lib/seo";
import { MCP_CLIENTS, MCP_URL, MCP_VERSION, mcpToolName } from "@/mcp/clients";

const FEATURES = [
  { id: "exact", Icon: CircleCheck },
  { id: "direction", Icon: ArrowLeftRight },
  { id: "link", Icon: Link2 },
] as const;

const EXAMPLES = ["validate", "models", "regex", "docker"] as const;

export async function generateMetadata({ params }: PageProps<"/[locale]/mcp">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "mcp" });
  const page = {
    title: t("metaTitle"),
    description: t("metaDescription"),
    url: absoluteUrl(mcpPath(locale)),
    imageAlt: t("title"),
  };
  return {
    title: { absolute: page.title },
    description: page.description,
    alternates: alternates(locale, mcpPath),
    openGraph: openGraph(locale, page),
    twitter: twitter(page),
  };
}

function CodeBlock({ code, label, name }: { code: string; label: string; name: string }) {
  return (
    <div className="mt-3 overflow-hidden rounded-md border bg-editor">
      <div className="flex h-8 items-center justify-between gap-2 border-b bg-surface-2 ps-3 pe-1">
        <span className="truncate font-mono text-[11px] text-muted-foreground">{label}</span>
        <CodeCopyButton text={code} name={name} />
      </div>
      <pre className="p-3 font-mono text-[13px] leading-6 wrap-anywhere whitespace-pre-wrap">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const h2 = "font-heading text-xl font-semibold tracking-tight";
const body = "mt-2 max-w-[75ch] text-sm leading-6 text-pretty text-muted-foreground";

/** What the MCP server does, how to add it to each client and what happens with the data. */
export default async function McpPage({ params }: PageProps<"/[locale]/mcp">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("mcp");
  const tRoot = await getTranslations();
  const url = absoluteUrl(mcpPath(locale));

  return (
    <div className="mx-auto w-full max-w-5xl px-5 pt-8 pb-20 md:px-10 md:pt-12">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: `${site.name} MCP server`,
            url,
            description: t("metaDescription"),
            applicationCategory: "DeveloperApplication",
            operatingSystem: "Any",
            softwareVersion: MCP_VERSION,
            inLanguage: localeTags[locale],
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
            publisher: { "@type": "Organization", name: site.name, url: site.url, logo: logoImage() },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: site.name, item: absoluteUrl(homePath(locale)) },
              { "@type": "ListItem", position: 2, name: tRoot("nav.mcp"), item: url },
            ],
          },
        ]}
      />

      <header>
        <p className="font-mono text-sm text-accent-text">{t("eyebrow")}</p>
        <h1 className="mt-2 font-heading text-2xl leading-tight font-bold tracking-tight text-balance md:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-4 max-w-[75ch] text-base leading-7 text-pretty text-muted-foreground">{t("lead")}</p>
        <div className="mt-2 max-w-xl">
          <CodeBlock code={MCP_URL} label={t("endpoint")} name={t("endpoint")} />
        </div>
      </header>

      <section aria-labelledby="mcp-features" className="mt-12">
        <h2 id="mcp-features" className={h2}>
          {t("featuresTitle")}
        </h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {FEATURES.map(({ id, Icon }) => (
            <li key={id} className="rounded-lg border bg-surface-1 p-4">
              <Icon className="mb-2 size-5 text-primary" aria-hidden />
              <h3 className="text-sm font-semibold">{t(`features.${id}.title`)}</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{t(`features.${id}.text`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mcp-install" className="mt-12">
        <h2 id="mcp-install" className={h2}>
          {t("installTitle")}
        </h2>
        <p className={body}>{t("installText")}</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {MCP_CLIENTS.map(({ id, label, code }) => (
            <article key={id} className="min-w-0 rounded-lg border bg-surface-1 p-4">
              <h3 className="text-sm font-semibold">{t(`clients.${id}.title`)}</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{t(`clients.${id}.text`)}</p>
              <CodeBlock code={code} label={label} name={t(`clients.${id}.title`)} />
            </article>
          ))}
        </div>
        <p className={body}>
          <strong className="font-semibold text-foreground">{t("clients.other.title")}.</strong>{" "}
          {t("clients.other.text")}
        </p>
      </section>

      <section aria-labelledby="mcp-usage" className="mt-12">
        <h2 id="mcp-usage" className={h2}>
          {t("usageTitle")}
        </h2>
        <p className={body}>{t("usageText")}</p>
        <ul className="mt-4 grid gap-2 md:grid-cols-2">
          {EXAMPLES.map((id) => (
            <li
              key={id}
              className="flex items-start gap-3 rounded-lg border bg-surface-1 p-4 font-mono text-[13px] leading-6"
            >
              <Terminal className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
              {t(`examples.${id}`)}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mcp-privacy" className="mt-12 flex gap-4 rounded-xl border bg-surface-1 p-5 md:p-6">
        <ShieldAlert className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 id="mcp-privacy" className={h2}>
            {t("privacyTitle")}
          </h2>
          <p className={body}>{t("privacyText")}</p>
          <p className={body}>{t("secretsText")}</p>
        </div>
      </section>

      <section aria-labelledby="mcp-tools" className="mt-12">
        <h2 id="mcp-tools" className={h2}>
          {t("toolsTitle")}
        </h2>
        <p className={body}>{t("toolsText", { count: tools.length })}</p>
        <p className={body}>{t("manualText")}</p>
        <div className="mt-6 space-y-6">
          {groupedTools().map(({ group, tools: list }) => (
            <section key={group} aria-labelledby={`mcp-${group}`}>
              <h3
                id={`mcp-${group}`}
                className="mb-2 font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase"
              >
                {tRoot(`groups.${group}`)}
              </h3>
              <ul className="divide-y rounded-lg border bg-surface-1">
                {list.map(({ id }) => (
                  <li key={id} className="grid gap-x-6 gap-y-1 px-4 py-3 text-sm md:grid-cols-[14rem_1fr]">
                    <Link
                      href={toolPath(id, locale)}
                      className="w-fit font-mono text-[13px] text-accent-text underline-offset-4 hover:underline"
                    >
                      {mcpToolName(id)}
                    </Link>
                    <span className="text-muted-foreground">{tRoot(`tools.${id}.short`)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
