"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CommandPalette } from "./command-palette";
import { Explorer } from "./explorer";
import { IdeProvider, useIde } from "./ide-context";
import { MobileNav } from "./mobile-nav";
import { StatusBar } from "./status-bar";
import { TabBar } from "./tab-bar";

const SettingsDialog = dynamic(() => import("./settings-dialog").then((m) => m.SettingsDialog), { ssr: false });

/** Settings code downloads the first time the dialog opens. */
function LazySettings() {
  const { settingsOpen } = useIde();
  const [loaded, setLoaded] = useState(false);
  if (settingsOpen && !loaded) setLoaded(true);
  return loaded ? <SettingsDialog /> : null;
}

/**
 * Page content. `data-explorer` lets pages use the width the collapsed explorer frees
 * (`group-data-[explorer=collapsed]/main:…`).
 */
function Main({ children }: { children: ReactNode }) {
  const { explorerOpen } = useIde();
  return (
    <main
      id="main"
      tabIndex={-1}
      data-explorer={explorerOpen ? "open" : "collapsed"}
      className="group/main relative min-h-0 flex-1 overflow-y-auto outline-none"
    >
      {children}
    </main>
  );
}

/** VS Code-like frame: explorer, tabs, content and status bar (bottom navigation on small screens). */
export function IdeShell({ children }: { children: ReactNode }) {
  const t = useTranslations("nav");
  return (
    <TooltipProvider delayDuration={400}>
      <IdeProvider>
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
        >
          {t("skip")}
        </a>
        {/*
          The frame is exactly one viewport tall and only its panels scroll. `relative` makes it (and
          <main>) the containing block of absolute descendants such as `sr-only` labels: otherwise
          they are placed against the document and can stretch it, scrolling the whole page.
        */}
        <div className="relative flex h-dvh flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1">
            <Explorer />
            <div className="flex min-w-0 flex-1 flex-col">
              <TabBar />
              <Main>{children}</Main>
            </div>
          </div>
          <StatusBar />
          <MobileNav />
        </div>
        <CommandPalette />
        <LazySettings />
      </IdeProvider>
    </TooltipProvider>
  );
}
