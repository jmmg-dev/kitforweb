"use client";

import { type ReactNode } from "react";
import { ArrowLeftRight, Eraser, FlaskConical, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getTool, type ToolId } from "@/config/tools";
import { CodeCopyButton } from "./copy-button";
import { ShareButton } from "./share-button";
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
  /** Tool-specific controls for the main action bar: what the input is, or actions that write it. */
  toolbar?: ReactNode;
  /** Controls that shape the result (format, indentation, view…): shown in the output panel, next to it. */
  outputOptions?: ReactNode;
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
  defaultInputSize?: number;
}

function PanelHeader({ label, actions, copy }: { label: string; actions?: ReactNode; copy?: string | (() => string) }) {
  return (
    // In a narrow panel the label gives way first and then the buttons wrap: a wider header would
    // make the whole panel scroll sideways.
    <div className="touch-bar flex min-h-9 shrink-0 items-center justify-between gap-2 border-b bg-surface-1 ps-3 pe-2 max-md:py-1">
      <span className="min-w-0 shrink-[999] truncate font-mono text-xs text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-1">
        {copy !== undefined && <CodeCopyButton text={copy} name={label} />}
        {actions}
      </div>
    </div>
  );
}

/**
 * The skeleton every tool shares: input on the left, result on the right with
 * its options above it, a fixed action bar (example, clear, swap) and a
 * copy button in the header of each panel. Learn one, know them all. Shareable tools add, at the
 * end of the bar, a button that copies a link to the view as it is.
 * On phones the panels stack and the actions are only their icons.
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
  outputOptions,
  onExample,
  onClear,
  onSwap,
  inputCopy,
  outputCopy,
  defaultInputSize,
}: ToolShellProps) {
  const t = useTranslations("common");
  const tool = getTool(toolId);

  return (
    // `relative` everywhere something clips: an absolute descendant (an `sr-only` label) is otherwise placed
    // against <main>, outside the panel that scrolls it, and makes the whole page scroll.
    <div className="relative flex min-h-0 flex-col overflow-hidden rounded-lg border bg-background md:h-full">
      <div
        role="toolbar"
        aria-label={t("actions")}
        className="touch-bar flex min-h-11 shrink-0 flex-wrap items-center gap-1 border-b bg-surface-1 px-2 py-1.5"
      >
        {onExample && (
          <Button type="button" variant="ghost" size="sm" onClick={onExample}>
            <FlaskConical />
            <span className="max-md:sr-only">{t("example")}</span>
          </Button>
        )}
        {onClear && (
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            <Eraser />
            <span className="max-md:sr-only">{t("clear")}</span>
          </Button>
        )}
        {onSwap && (
          <Button type="button" variant="ghost" size="sm" onClick={onSwap}>
            <ArrowLeftRight />
            <span className="max-md:sr-only">{t("swap")}</span>
          </Button>
        )}
        {toolbar && (
          // On phones what is marked with data-toolbar-row (ToolbarGrid…) takes its own row, under the actions
          <div className="flex flex-wrap items-center gap-1 border-l ps-2 max-md:has-[>[data-toolbar-row]]:w-full max-md:has-[>[data-toolbar-row]]:border-t max-md:has-[>[data-toolbar-row]]:border-l-0 max-md:has-[>[data-toolbar-row]]:px-1 max-md:has-[>[data-toolbar-row]]:pt-2">
            {toolbar}
          </div>
        )}
        {tool.shareable && !tool.sensitive && (
          <div className="ms-auto flex flex-wrap items-center justify-end gap-1">
            <ShareButton toolId={toolId} />
          </div>
        )}
        {tool.sensitive && (
          <div className="ms-auto flex items-center gap-1">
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
          </div>
        )}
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
              {outputOptions && (
                <div className="touch-bar flex shrink-0 flex-wrap items-center gap-1 border-b bg-surface-1 px-2 py-1">
                  {outputOptions}
                </div>
              )}
              {/* On phones it has its own height, so the rows of options do not take lines from the result. */}
              <div className="relative min-h-0 flex-1 overflow-auto max-md:h-[55vh] max-md:min-h-72 max-md:flex-none">
                {output}
              </div>
            </section>
          }
        />
      </div>
    </div>
  );
}
