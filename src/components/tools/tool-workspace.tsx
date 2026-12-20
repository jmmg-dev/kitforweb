"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentType } from "react";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { toolLoaders } from "@/config/tool-loaders";
import { tools, type ToolId } from "@/config/tools";
import { toolLink, type ToolLinkStatus } from "@/lib/tool-link";
import { isToolLinkHash } from "@/lib/utils/share/tool-link";

function ToolSkeleton() {
  return <div className="h-[60vh] animate-pulse rounded-lg border bg-surface-1 md:h-full" aria-hidden />;
}

// One lazily-loaded, client-only component per tool. Nothing is downloaded
// until a tool is actually rendered.
const components = Object.fromEntries(
  tools.map((tool) => [tool.id, dynamic(toolLoaders[tool.id], { ssr: false, loading: ToolSkeleton })]),
) as Record<ToolId, ComponentType>;

/**
 * Content of the link the page was opened with (`#data=…`, the ones the MCP server returns). It is
 * decoded before the tool mounts, because tools read it while they initialise their state. `key`
 * changes with every new link, so one opened on the same page starts the tool again.
 */
function useToolLink(toolId: ToolId) {
  const [link, setLink] = useState<{ toolId: ToolId; key: number; status: ToolLinkStatus } | null>(null);

  useEffect(() => {
    let active = true;
    const read = async (onlyLinks: boolean) => {
      // The fragment also changes for other reasons (a heading of the page): the tool stays as it is.
      if (onlyLinks && !isToolLinkHash(window.location.hash)) return;
      const status = await toolLink.receive(toolId, window.location.hash);
      if (active) setLink((prev) => ({ toolId, key: (prev?.key ?? 0) + 1, status }));
    };
    const onHashChange = () => void read(true);
    void read(false);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      active = false;
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [toolId]);

  return link?.toolId === toolId ? link : null;
}

/**
 * Once the user works on the tool, the link no longer describes what is on screen: without its
 * fragment, a reload opens the last content instead of the original one.
 */
function dropLinkHash() {
  if (!isToolLinkHash(window.location.hash)) return;
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

/** Interactive part of a tool page. SEO content is rendered by the server around it. */
export function ToolWorkspace({ toolId }: { toolId: ToolId }) {
  const t = useTranslations("common");
  const link = useToolLink(toolId);
  const Tool = components[toolId];
  return (
    // Desktop: fills the rest of the page's height (never below 30rem; <main> scrolls if it must).
    <div
      className="flex flex-col gap-3 md:min-h-[30rem] md:flex-1"
      data-testid="tool-workspace"
      onInputCapture={dropLinkHash}
      onPasteCapture={dropLinkHash}
      onDropCapture={dropLinkHash}
      onClickCapture={dropLinkHash}
    >
      {link?.status === "damaged" && (
        <p
          role="alert"
          className="flex shrink-0 items-start gap-2 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          {t("linkDamaged")}
        </p>
      )}
      <div className="md:min-h-0 md:flex-1">{link ? <Tool key={link.key} /> : <ToolSkeleton />}</div>
    </div>
  );
}
