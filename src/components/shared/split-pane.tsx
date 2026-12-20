"use client";

import type { ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { useIsDesktop } from "@/hooks/use-media-query";

interface SplitPaneProps {
  start: ReactNode;
  end: ReactNode;
  /** Initial size of the first panel, in percent. */
  defaultStart?: number;
}

/** Two resizable panels side by side; stacked on small screens, with an arrow from one to the other. */
export function SplitPane({ start, end, defaultStart = 50 }: SplitPaneProps) {
  const desktop = useIsDesktop();
  if (!desktop) {
    return (
      <div className="flex flex-col">
        <div className="h-[55vh] min-h-72">{start}</div>
        {/* What is below comes from what is above. */}
        <div className="grid shrink-0 place-items-center border-y bg-surface-1 py-1" data-testid="flow-arrow">
          <span className="grid size-6 place-items-center rounded-full border text-muted-foreground">
            <ArrowDown className="size-3.5" aria-hidden />
          </span>
        </div>
        {/* As tall as it needs: ToolShell sizes the result, whatever its options take. */}
        <div>{end}</div>
      </div>
    );
  }
  return (
    <ResizablePanelGroup orientation="horizontal" className="h-full">
      <ResizablePanel defaultSize={`${defaultStart}`} minSize="20">
        {start}
      </ResizablePanel>
      <ResizableHandle withHandle className="hover:bg-primary/60 focus-visible:bg-primary" />
      <ResizablePanel defaultSize={`${100 - defaultStart}`} minSize="20">
        {end}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
