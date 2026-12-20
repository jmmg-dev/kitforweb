"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Heart, PanelLeftClose, PanelLeftOpen, Plug, Search, Settings, Star, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/shared/logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { groupedTools, getTool, tools, type ToolDefinition, type ToolId } from "@/config/tools";
import { useAppLocale } from "@/hooks/use-app-locale";
import { useHydrated } from "@/hooks/use-layout-prefs";
import { useWorkspace } from "@/hooks/use-workspace";
import { FAVORITES_BOOT_STYLE_ID } from "@/lib/layout-prefs";

/**
 * The star looks pressed from the cookie's mark on <html> (set before the first paint), not
 * from React state, so it is already blue while the page loads.
 */
const FAVORITES_ON_TEXT = "[html[data-favorites=on]_&]:text-primary";
import { homePath, mcpPath, supportPath, toolPath } from "@/lib/routes";
import { matchesQuery } from "@/lib/utils/search/match";
import { searchWords } from "@/lib/utils/search/words";
import { workspaceActions } from "@/lib/workspace-store";
import { cn } from "cn";
import { useIde } from "./ide-context";

/** Explorer row: tall and with bigger text on phones, where the explorer is a full-screen menu. */
const rowClass = (active: boolean) =>
  cn(
    "group flex h-13 items-center gap-4 rounded-e-md px-3 text-lg text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground focus-visible:bg-surface-3 focus-visible:text-foreground focus-visible:outline-none md:h-8 md:gap-2 md:px-2 md:text-[13px]",
    active && "bg-accent text-foreground shadow-[inset_2px_0_0_var(--primary)] focus-visible:bg-accent",
  );

function ToolRow({ tool, favorite }: { tool: ToolDefinition; favorite: boolean }) {
  const t = useTranslations();
  const locale = useAppLocale();
  const pathname = usePathname();
  const { closeMobileExplorer } = useIde();
  const href = toolPath(tool.id, locale);
  const active = pathname === href;
  const Icon = tool.icon;
  const name = t(`tools.${tool.id}.name`);

  return (
    <li className="relative" data-tool={tool.id}>
      <Link
        href={href}
        className={rowClass(active)}
        aria-current={active ? "page" : undefined}
        onClick={closeMobileExplorer}
      >
        <Icon className={cn("size-6 shrink-0 md:size-4", active && "text-primary")} aria-hidden />
        <span className="truncate pe-12 md:pe-6">{name}</span>
      </Link>
      <button
        type="button"
        onClick={() => workspaceActions.toggleFavorite(tool.id)}
        aria-label={favorite ? t("explorer.removeFavorite", { name }) : t("explorer.addFavorite", { name })}
        aria-pressed={favorite}
        className={cn(
          "absolute inset-y-0 end-1 my-auto grid size-11 place-items-center rounded text-muted-foreground hover:text-primary focus-visible:opacity-100 md:size-6",
          // Always visible on phones: there is no hover to show it
          !favorite && "md:opacity-0 md:group-hover:opacity-100 md:[li:hover_&]:opacity-100",
        )}
      >
        <Star className={cn("size-5 md:size-3.5", favorite && "fill-primary text-primary")} aria-hidden />
      </button>
    </li>
  );
}

const iconButton =
  "grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground";

/**
 * Desktop rail shown while the explorer is collapsed: home (brand icon), expand, the favorite
 * tools and, at the bottom, the MCP server, settings and support.
 */
function CollapsedRail() {
  const t = useTranslations();
  const locale = useAppLocale();
  const pathname = usePathname();
  const { setExplorerOpen, setSettingsOpen, explorerView, setExplorerView, openPalette } = useIde();
  const { favorites } = useWorkspace();
  const favoritesOnly = explorerView === "favorites";
  // Every tool by group or, with the star on, only the favorites (that are still published).
  const groups = favoritesOnly
    ? [{ group: "favorites", items: favorites.filter((id) => tools.some((tool) => tool.id === id)).map(getTool) }]
    : groupedTools().map(({ group, tools: items }) => ({ group, items }));

  const item = (label: string, child: React.ReactNode) => (
    <Tooltip>
      <TooltipTrigger asChild>{child}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );

  return (
    <nav
      aria-label={t("nav.explorer")}
      className="kfw-rail hidden w-12 shrink-0 flex-col items-center gap-1 border-e bg-surface-1 py-2 md:flex"
    >
      {item(
        t("nav.home"),
        <Link href={homePath(locale)} aria-label={t("nav.home")} className="mb-1 rounded-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={32} height={32} className="size-8" />
        </Link>,
      )}
      {item(
        t("explorer.expand"),
        <button
          type="button"
          className={iconButton}
          onClick={() => setExplorerOpen(true)}
          aria-label={t("explorer.expand")}
        >
          <PanelLeftOpen className="size-4" aria-hidden />
        </button>,
      )}
      <hr className="my-1 w-6 shrink-0 border-border/70" />
      {item(
        t("nav.search"),
        <button type="button" className={iconButton} onClick={() => openPalette()} aria-label={t("nav.search")}>
          <Search className="size-4" aria-hidden />
        </button>,
      )}
      {/* Same filter as the star in the expanded explorer: both show the favorites. */}
      {item(
        t("explorer.favoritesOnly"),
        <button
          type="button"
          className={cn(iconButton, FAVORITES_ON_TEXT)}
          onClick={() => setExplorerView(favoritesOnly ? "tools" : "favorites")}
          aria-pressed={favoritesOnly}
          aria-label={t("explorer.favoritesOnly")}
        >
          <Star className="size-4 [html[data-favorites=on]_&]:fill-primary" aria-hidden />
        </button>,
      )}
      <hr className="my-1 w-6 shrink-0 border-border/70" />
      <div
        aria-label={t(favoritesOnly ? "nav.favorites" : "nav.explorer")}
        role="group"
        className="flex min-h-0 flex-col items-center gap-1 overflow-y-auto"
      >
        {groups.map(({ group, items }, i) => (
          <ul
            key={group}
            data-tool-group
            className={cn("flex flex-col items-center gap-1", i > 0 && "mt-1 border-t border-border/70 pt-2")}
          >
            {items.map((tool) => {
              const Icon = tool.icon;
              const name = t(`tools.${tool.id}.name`);
              const href = toolPath(tool.id, locale);
              return (
                <li key={tool.id} data-tool={tool.id}>
                  {item(
                    name,
                    <Link
                      href={href}
                      aria-label={name}
                      aria-current={pathname === href ? "page" : undefined}
                      className={cn(iconButton, "aria-[current=page]:bg-accent aria-[current=page]:text-primary")}
                    >
                      <Icon className="size-4" aria-hidden />
                    </Link>,
                  )}
                </li>
              );
            })}
          </ul>
        ))}
      </div>
      {/* MCP server, settings and support, at the bottom. */}
      <div className="mt-auto flex flex-col items-center gap-1 pt-1">
        <hr className="mb-1 w-6 shrink-0 border-border/70" />
        {item(
          t("nav.mcp"),
          <Link
            href={mcpPath(locale)}
            aria-label={t("nav.mcp")}
            aria-current={pathname === mcpPath(locale) ? "page" : undefined}
            className={cn(iconButton, "aria-[current=page]:bg-accent aria-[current=page]:text-primary")}
          >
            <Plug className="size-4" aria-hidden />
          </Link>,
        )}
        <hr className="my-1 w-6 shrink-0 border-border/70" />
        {item(
          t("nav.settings"),
          <button
            type="button"
            className={iconButton}
            onClick={() => setSettingsOpen(true)}
            aria-label={t("nav.settings")}
          >
            <Settings className="size-4" aria-hidden />
          </button>,
        )}
        <hr className="my-1 w-6 shrink-0 border-border/70" />
        {item(
          t("nav.supportLong"),
          <Link href={supportPath(locale)} aria-label={t("nav.supportLong")} className={cn(iconButton, "text-primary")}>
            <Heart className="size-4 fill-current" aria-hidden />
          </Link>,
        )}
      </div>
    </nav>
  );
}

export function Explorer() {
  const t = useTranslations();
  const locale = useAppLocale();
  const {
    explorerOpen,
    setExplorerOpen,
    setSettingsOpen,
    mobileExplorerOpen,
    explorerView,
    showView,
    searchRef,
    closeMobileExplorer,
  } = useIde();
  const { favorites } = useWorkspace();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const favoritesOnly = explorerView === "favorites";
  const hydrated = useHydrated();

  // Once React renders the saved view, the boot script's "hide the non-favorites" style goes.
  useEffect(() => {
    if (hydrated) document.getElementById(FAVORITES_BOOT_STYLE_ID)?.remove();
  }, [hydrated]);

  const visible = useMemo(() => {
    const match = (tool: ToolDefinition) =>
      matchesQuery(query, [
        t(`tools.${tool.id}.name`),
        t(`tools.${tool.id}.short`),
        ...searchWords(tool, t),
        tool.slugs[locale],
      ]);
    return new Set(tools.filter(match).map((x) => x.id));
  }, [query, t, locale]);

  const list = (ids: ToolId[]) => ids.filter((id) => visible.has(id)).map(getTool);
  const favs = list(favorites);
  const searching = query.trim() !== "";
  const title = t(`nav.${explorerView === "tools" ? "explorer" : explorerView}`);

  return (
    <>
      <aside
        aria-label={title}
        className={cn(
          "kfw-explorer flex-col bg-surface-1",
          // Mobile: fills the screen down to the bottom nav (same height as its h-13). Desktop: collapsible side panel.
          "fixed inset-x-0 top-0 bottom-13 z-40 md:static md:z-auto md:w-64 md:border-e",
          mobileExplorerOpen ? "flex" : "hidden",
          !hydrated || explorerOpen ? "md:flex" : "md:hidden",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b ps-5 pe-3 md:h-12 md:ps-3 md:pe-2">
          <Link href={homePath(locale)} onClick={closeMobileExplorer} className="rounded-sm text-foreground">
            <Logo className="h-7 w-auto md:h-5" />
          </Link>
          <button
            type="button"
            className={cn(iconButton, "hidden md:grid")}
            onClick={() => setExplorerOpen(false)}
            aria-label={t("explorer.collapse")}
            title={t("explorer.collapse")}
          >
            <PanelLeftClose className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className={cn(iconButton, "size-11 md:hidden")}
            onClick={closeMobileExplorer}
            aria-label={t("common.close")}
          >
            <X className="size-6" aria-hidden />
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2 px-4 py-3 md:gap-1 md:p-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground md:start-2 md:size-3.5"
              aria-hidden
            />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              placeholder={t("explorer.searchPlaceholder")}
              aria-label={t("explorer.searchPlaceholder")}
              className="h-12 w-full rounded-md border bg-background ps-10 pe-3 text-base outline-none placeholder:text-muted-foreground focus:border-primary focus:shadow-glow md:h-8 md:ps-7 md:pe-2 md:text-[13px]"
            />
          </div>
          {/* Filters the list (and the search) to the favorite tools. */}
          <button
            type="button"
            className={cn(
              iconButton,
              "size-12 shrink-0 border md:size-8",
              FAVORITES_ON_TEXT,
              "[html[data-favorites=on]_&]:border-primary/60",
            )}
            onClick={() => showView(favoritesOnly ? "tools" : "favorites")}
            aria-pressed={favoritesOnly}
            aria-label={t("explorer.favoritesOnly")}
            title={t("explorer.favoritesOnly")}
          >
            <Star className="size-5 md:size-4 [html[data-favorites=on]_&]:fill-primary" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-8 md:px-2 md:pb-4">
          {explorerView === "favorites" ? (
            favs.length ? (
              <ul className="space-y-1 md:space-y-0">
                {favs.map((tool) => (
                  <ToolRow key={tool.id} tool={tool} favorite />
                ))}
              </ul>
            ) : (
              <p className="px-3 py-3 text-base text-muted-foreground md:px-2 md:text-xs md:leading-5">
                {t("explorer.noFavorites")}
              </p>
            )
          ) : (
            <>
              {/* No "Home" row (the logo links home) and no favorites block (the star filters them). */}
              {visible.size === 0 && (
                <p className="px-3 py-3 text-base text-muted-foreground md:px-2 md:text-xs">
                  {t("explorer.noResults")}
                </p>
              )}
              {groupedTools()
                .map(({ group, tools: list }) => ({ group, items: list.filter((tool) => visible.has(tool.id)) }))
                .filter(({ items }) => items.length > 0)
                .map(({ group, items }, i) => (
                  <section
                    key={group}
                    data-tool-group
                    aria-labelledby={`explorer-${group}`}
                    className={cn(i > 0 && "mt-4 border-t border-border/70 pt-2 md:mt-2 md:pt-1")}
                  >
                    <h2
                      id={`explorer-${group}`}
                      className="px-3 pt-4 pb-2 font-mono text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase md:px-2 md:pt-3 md:pb-1 md:text-[10px]"
                    >
                      {t(`groups.${group}`)}
                    </h2>
                    <ul className="space-y-1 md:space-y-0">
                      {items.map((tool) => (
                        <ToolRow key={tool.id} tool={tool} favorite={favorites.includes(tool.id)} />
                      ))}
                    </ul>
                  </section>
                ))}
              {!searching && (
                <div data-explorer-extras>
                  <hr className="my-4 border-border/70 md:my-2" />
                  <ul className="space-y-1 md:space-y-0">
                    <li>
                      <Link
                        href={mcpPath(locale)}
                        aria-current={pathname === mcpPath(locale) ? "page" : undefined}
                        className={rowClass(pathname === mcpPath(locale))}
                        onClick={closeMobileExplorer}
                      >
                        <Plug className="size-6 shrink-0 md:size-4" aria-hidden />
                        {t("nav.mcp")}
                      </Link>
                    </li>
                    <li className="mt-4 border-t border-border/70 pt-4 md:mt-2 md:pt-2">
                      <button
                        type="button"
                        className={cn(rowClass(false), "w-full")}
                        onClick={() => {
                          closeMobileExplorer();
                          setSettingsOpen(true);
                        }}
                      >
                        <Settings className="size-6 shrink-0 md:size-4" aria-hidden />
                        {t("nav.settings")}
                      </button>
                    </li>
                    <li className="mt-4 border-t border-border/70 pt-4 md:mt-2 md:pt-2">
                      <Link href={supportPath(locale)} className={rowClass(false)} onClick={closeMobileExplorer}>
                        <Heart className="size-6 shrink-0 fill-current text-primary md:size-4" aria-hidden />
                        {t("nav.support")}
                      </Link>
                    </li>
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
      {/* Until hydration both are rendered and the CSS (html[data-explorer]) shows the right one. */}
      {(!hydrated || !explorerOpen) && <CollapsedRail />}
    </>
  );
}
