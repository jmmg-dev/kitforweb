import Link from "next/link";
import { ArrowRight, Plug } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { mcpPath } from "@/lib/routes";

/** Home card that presents the MCP server and leads to its page. */
export async function McpPanel({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "mcp" });
  return (
    <section
      aria-labelledby="mcp-panel-title"
      className="mt-8 flex flex-col gap-5 rounded-xl border bg-surface-1 p-6 md:flex-row md:items-center md:gap-8 md:p-8"
    >
      <Plug className="size-8 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id="mcp-panel-title" className="font-heading text-xl font-semibold tracking-tight">
          {t("panelTitle")}
        </h2>
        <p className="mt-2 max-w-[70ch] text-sm leading-6 text-pretty text-muted-foreground">{t("panelText")}</p>
      </div>
      <Link
        href={mcpPath(locale)}
        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground shadow-glow transition-shadow hover:shadow-glow-strong"
      >
        {t("panelCta")}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
