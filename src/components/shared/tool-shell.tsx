"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, Eraser, FlaskConical, Link2, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getTool, type ToolId } from "@/config/tools";
import { CodeCopyButton } from "./copy-button";
import { SplitPane } from "./split-pane";

export interface ToolShellProps {
  toolId: ToolId;
  input: ReactNode;
  output: ReactNode;
  inputLabel: string;
  outputLabel: string;
  /** Extra controls shown in each panel header. */
  inputActions?: ReactNode;
  outputActions?: ReactNode;
  /** Tool-specific controls for the main action bar. */
  toolbar?: ReactNode;
  onExample?: () => void;
  onClear?: () => void;
  onSwap?: () => void;
  /**
   * What the copy button in each panel header copies: the input as typed and
   * the result. A button is hidden while its text is empty, so a result that
   * is only a status ("valid", "identical") passes nothing. A function is read
   * on click: pass one only when there is something to copy. Panels holding
   * several editors give each one its own EditorHeader instead.
   *
   * Only for a panel that shows one result. When it shows several (formats,
   * items, blocks) each one gets its own CopyButton and the header has none:
   * a header button would copy just one of them, or repeat a button already there.
   */
  inputCopy?: string | (() => string);
  outputCopy?: string | (() => string);
  /** Builds the share link (only for shareable, non-sensitive tools). */
  onShare?: () => string;
  defaultInputSize?: number;
}

function PanelHeader({ label, actions, copy }: { label: string; actions?: ReactNode; copy?: string | (() => string) }) {
  return (
    // In a narrow panel the label gives way first and then the buttons wrap: a wider header would
    // make the whole panel scroll sideways.
    <div className="flex min-h-9 shrink-0 items-center justify-between gap-2 border-b bg-surface-1 ps-3 pe-2">
      <span className="min-w-0 shrink-[999] truncate font-mono text-xs text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-1">
        {copy !== undefined && <CodeCopyButton text={copy} name={label} />}
        {actions}
      </div>
    </div>
  );
}

/**
 * The skeleton every tool shares: input on the left, result on the right, a
 * fixed action bar (example, clear, swap, share) and a copy button in the
 * header of each panel. Learn one, know them all.
 */
export function ToolShell({
  toolId,
  input,
  output,
  inputLabel,
  outputLabel,
  inputActions,
  outputActions,
  toolbar,
  onExample,
  onClear,
  onSwap,
  inputCopy,
  outputCopy,
  onShare,
  defaultInputSize,
}: ToolShellProps) {
  const t = useTranslations("common");
  const tool = getTool(toolId);
  const [shared, setShared] = useState(false);

  const share = async () => {
    if (!onShare) return;
    const link = onShare();
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // The link is also in the address bar.
    }
    setShared(true);
    window.setTimeout(() => setShared(false), 1500);
  };

  return (
    // `relative` everywhere something clips: an absolute descendant (an `sr-only` label) is otherwise placed
    // against <main>, outside the panel that scrolls it, and makes the whole page scroll.
    <div className="relative flex min-h-0 flex-col overflow-hidden rounded-lg border bg-background md:h-full">
      <div
        role="toolbar"
        aria-label={t("actions")}
        className="flex min-h-11 shrink-0 flex-wrap items-center gap-1 border-b bg-surface-1 px-2 py-1.5"
      >
        {onExample && (
          <Button type="button" variant="ghost" size="sm" onClick={onExample}>
            <FlaskConical />
            {t("example")}
          </Button>
        )}
        {onClear && (
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            <Eraser />
            {t("clear")}
          </Button>
        )}
        {onSwap && (
          <Button type="button" variant="ghost" size="sm" onClick={onSwap}>
            <ArrowLeftRight />
            {t("swap")}
          </Button>
        )}
        {toolbar && <div className="flex flex-wrap items-center gap-1 border-l ps-2">{toolbar}</div>}
        <div className="ms-auto flex items-center gap-1">
          {tool.sensitive && (
            <Tooltip>
              <TooltipTrigger asChild>
                {/* Focusable so keyboard users can read the explanation too. */}
                <span
                  tabIndex={0}
                  className="hidden cursor-help items-center gap-1 rounded-sm text-xs text-muted-foreground sm:inline-flex"
                >
                  <ShieldAlert className="size-3.5 text-warning" aria-hidden />
                  {t("sensitive")}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-72">
                {t("sensitiveHint")}
              </TooltipContent>
            </Tooltip>
          )}
          {onShare && tool.shareable && !tool.sensitive && (
            <Button type="button" variant="ghost" size="sm" onClick={share}>
              {shared ? <Check className="text-success" /> : <Link2 />}
              {shared ? t("linkCopied") : t("share")}
            </Button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <SplitPane
          defaultStart={defaultInputSize}
          start={
            <section className="flex h-full min-h-0 flex-col" aria-label={inputLabel}>
              <PanelHeader label={inputLabel} actions={inputActions} copy={inputCopy} />
              <div className="relative min-h-0 flex-1 overflow-auto">{input}</div>
            </section>
          }
          end={
            <section className="flex h-full min-h-0 flex-col" aria-label={outputLabel}>
              <PanelHeader label={outputLabel} actions={outputActions} copy={outputCopy} />
              <div className="relative min-h-0 flex-1 overflow-auto">{output}</div>
            </section>
          }
        />
      </div>
    </div>
  );
}
