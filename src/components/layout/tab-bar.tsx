"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Command, Heart, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { getTool, type ToolId } from "@/config/tools";
import { useAppLocale } from "@/hooks/use-app-locale";
import { useWorkspace } from "@/hooks/use-workspace";
import { homePath, supportPath, toolFromPath, toolPath } from "@/lib/routes";
import { workspaceActions } from "@/lib/workspace-store";
import { cn } from "cn";
import { useIde } from "./ide-context";

const tabClass = (active: boolean) =>
  cn(
    "group relative flex h-full max-w-full shrink-0 items-center gap-2 border-e px-3 text-[13px] transition-colors",
    active
      ? "bg-background text-foreground before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-primary before:shadow-glow"
      : "bg-surface-1 text-muted-foreground hover:text-foreground",
  );

/** Open tools as tabs, like an editor. */
export function TabBar() {
  const t = useTranslations();
  const locale = useAppLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { tabs } = useWorkspace();
  const { openPalette } = useIde();
  const current = toolFromPath(pathname);

  // Every visit to a tool opens its tab.
  useEffect(() => {
    if (current) workspaceActions.visit(current);
  }, [current]);

  // The current tab is always whole in view, close button included: on a phone the others push it out.
  const navRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);
  const hasTab = current !== undefined && tabs.includes(current);
  useEffect(() => {
    const nav = navRef.current;
    const tab = activeRef.current;
    if (!nav || !tab) return;
    const reveal = () => {
      const box = nav.getBoundingClientRect();
      const { left, right } = tab.getBoundingClientRect();
      if (left < box.left) nav.scrollLeft -= box.left - left;
      else if (right > box.right) nav.scrollLeft += Math.ceil(right - box.right);
    };
    reveal();
    // Turning the phone, or the font loading, changes the widths
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    observer.observe(tab);
    return () => observer.disconnect();
  }, [current, hasTab]);

  const close = (id: ToolId) => {
    if (id === current) {
      const i = tabs.indexOf(id);
      const next = tabs[i + 1] ?? tabs[i - 1];
      router.push(next ? toolPath(next, locale) : homePath(locale));
    }
    workspaceActions.closeTab(id);
  };

  const isHome = pathname === homePath(locale);

  return (
    <div className="flex h-9 shrink-0 items-stretch border-b bg-surface-1">
      <nav
        ref={navRef}
        aria-label={t("nav.openTabs")}
        className="flex min-w-0 flex-1 [scrollbar-width:none] items-stretch overflow-x-auto"
      >
        {/* Home is just the brand icon, like the mobile navigation. */}
        {isHome && (
          <Link href={homePath(locale)} aria-current="page" aria-label={t("nav.home")} className={tabClass(true)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={24} height={24} className="size-6" />
          </Link>
        )}
        {tabs.map((id) => {
          const tool = getTool(id);
          const active = id === current;
          const Icon = tool.icon;
          const name = t(`tools.${id}.name`);
          return (
            <div
              key={id}
              ref={active ? activeRef : undefined}
              className={tabClass(active)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  close(id);
                }
              }}
            >
              <Link
                href={toolPath(id, locale)}
                aria-current={active ? "page" : undefined}
                className="flex min-w-0 items-center gap-2 outline-none after:absolute after:inset-0 focus-visible:underline"
              >
                <Icon
                  className={cn("size-3.5 shrink-0", active ? "text-primary" : "text-muted-foreground")}
                  aria-hidden
                />
                <span className="truncate">{name}</span>
              </Link>
              <button
                type="button"
                onClick={() => close(id)}
                aria-label={t("nav.closeTab", { name })}
                className={cn(
                  "relative z-10 grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-surface-3 hover:text-foreground",
                  // Touch screens have no hover to show it
                  !active && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
                )}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          );
        })}
      </nav>
      {/* Support my projects: the #support section at the end of the home page. */}
      <Link
        href={supportPath(locale)}
        aria-label={t("nav.supportLong")}
        title={t("nav.supportLong")}
        className="grid w-9 shrink-0 place-items-center border-s text-primary transition-colors hover:bg-surface-2"
      >
        <Heart className="size-4 fill-current" aria-hidden />
      </Link>
      <button
        type="button"
        onClick={() => openPalette()}
        className="hidden shrink-0 items-center gap-2 border-s px-3 text-xs text-muted-foreground hover:text-foreground sm:flex"
      >
        <Command className="size-3.5" aria-hidden />
        {t("palette.open")}
        <kbd className="rounded border bg-background px-1.5 font-mono text-[10px]">Ctrl K</kbd>
      </button>
    </div>
  );
}
