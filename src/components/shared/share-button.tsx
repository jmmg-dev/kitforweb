"use client";

import { useEffect, useState } from "react";
import { Check, CircleAlert, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { ToolId } from "@/config/tools";
import { shareState } from "@/lib/share-state";
import { encodeToolLink, MAX_TOOL_LINK } from "@/lib/utils/share/tool-link";

type Result = { ok: boolean; messages: string[] };

/** The link to this page with the content and options of the tool (`#data=…`), or why there is none. */
async function buildLink(toolId: ToolId): Promise<{ url: string } | { error: string }> {
  const { data, notices } = shareState.collect(toolId);
  const blocking = notices.find((n) => n.blocks);
  if (blocking) return { error: blocking.message };
  const url = `${location.origin}${location.pathname}#${await encodeToolLink(data)}`;
  return url.length > MAX_TOOL_LINK ? { error: "shareTooLong" } : { url };
}

/**
 * Copies a link that opens the tool as it is on screen: what the copy buttons do with the code,
 * this does with the whole view, so a colleague sees the same. Only content and options travel,
 * never what the link cannot carry (a loaded file, an image), and that is said when it happens.
 */
export function ShareButton({ toolId }: { toolId: ToolId }) {
  const t = useTranslations("common");
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!result) return;
    const id = window.setTimeout(() => setResult(null), result.messages.length ? 5000 : 1500);
    return () => window.clearTimeout(id);
  }, [result]);

  const share = async () => {
    const link = buildLink(toolId);
    try {
      // Safari only lets a page write the clipboard during the click: the item takes the link
      // as a promise, since compressing it is asynchronous.
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
        const blob = link.then((l) => {
          if ("error" in l) throw new Error(l.error);
          return new Blob([l.url], { type: "text/plain" });
        });
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      } else {
        const l = await link;
        if ("error" in l) throw new Error(l.error);
        await navigator.clipboard.writeText(l.url);
      }
      const notes = shareState.collect(toolId).notices.map((n) => n.message);
      setResult({ ok: true, messages: notes });
    } catch {
      const l = await link.catch(() => null);
      setResult({ ok: false, messages: [l && "error" in l ? l.error : "shareFailed"] });
    }
  };

  return (
    <>
      {result && result.messages.length > 0 && (
        <p
          role="status"
          className={`flex items-start gap-1 text-xs ${result.ok ? "text-muted-foreground" : "text-destructive"} max-md:order-last max-md:basis-full max-md:px-1`}
        >
          {!result.ok && <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />}
          {result.messages.map((m) => t(m)).join(" ")}
        </p>
      )}
      <Button type="button" variant="ghost" size="sm" onClick={share}>
        {result?.ok ? <Check className="text-success" /> : <Link2 />}
        <span className="max-md:sr-only" aria-live="polite">
          {result?.ok ? t("linkCopied") : t("share")}
        </span>
      </Button>
    </>
  );
}
