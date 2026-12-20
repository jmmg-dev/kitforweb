"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, CircleAlert, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { CodeEditor } from "@/components/shared/code-editor";
import { EditorHeader } from "@/components/shared/copy-button";
import { FileDrop, FileOpenButton } from "@/components/shared/file-drop";
import { ToolShell } from "@/components/shared/tool-shell";
import { Segmented, ToolbarSwitch } from "@/components/shared/toolbar-controls";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/hooks/use-debounced";
import { useSettled } from "@/hooks/use-settled";
import { useToolInput } from "@/hooks/use-tool-input";
import { useToolOption } from "@/hooks/use-tool-option";
import { changeBlocks, unifiedPatch, type DiffLine, type DiffResult, type DiffRow } from "@/lib/utils/text/diff";
import { runDiffInWorker } from "@/lib/workers";
import { cn } from "cn";

const LEFT = `function total(items) {
  let sum = 0;
  for (const item of items) {
    sum += item.price;
  }
  return sum;
}

export default total;`;

const RIGHT = `function total(items, taxRate = 0) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.quantity;
  }
  return sum * (1 + taxRate);
}

export default total;`;

type View = "split" | "inline";

function Content({ line, tone, modified }: { line: DiffLine; tone: "del" | "ins" | null; modified?: boolean }) {
  return (
    <>
      {line.parts.map((p, i) => (
        <span
          key={i}
          className={cn(
            // In a modified line the changed words are a bright orange on both sides
            p.changed && modified && "rounded-sm bg-modified/50",
            p.changed && !modified && tone === "del" && "rounded-sm bg-destructive/30",
            p.changed && !modified && tone === "ins" && "rounded-sm bg-success/30",
          )}
        >
          {p.text}
        </span>
      ))}
    </>
  );
}

// Modified lines in the warning colour (as in the JSON diff) on both sides, with the changed words in orange.
const ROW_BG = { del: "bg-destructive/10", ins: "bg-success/10", mod: "bg-warning/15" } as const;

function Cell({ line, tone, modified }: { line?: DiffLine; tone: "del" | "ins" | null; modified?: boolean }) {
  return (
    <>
      <td className="w-10 border-e px-2 text-end align-top text-muted-foreground select-none">{line?.n}</td>
      <td
        className={cn(
          "px-2 align-top break-all whitespace-pre-wrap",
          line && tone && ROW_BG[modified ? "mod" : tone],
          !line && "bg-muted/40",
        )}
      >
        {line && <Content line={line} tone={tone} modified={modified} />}
      </td>
    </>
  );
}

/** Where a row stands in the change navigation: the block it starts, and whether it is in the current one. */
type RowMark = (i: number) => { "data-block"?: number; className?: string };

/** An accent bar on the left of the rows of the change being viewed. */
const CURRENT = "[&>td:first-child]:shadow-[inset_3px_0_0_var(--primary)]";

function SplitRows({ rows, skip, mark }: { rows: DiffRow[]; skip: (n: number) => ReactNode; mark: RowMark }) {
  return rows.map((r, i) => {
    if (r.kind === "skip") return <tr key={i}>{skip(r.count)}</tr>;
    const left = r.kind === "insert" ? undefined : r.left;
    const right = r.kind === "delete" ? undefined : r.right;
    const changed = r.kind !== "equal";
    return (
      <tr key={i} data-kind={r.kind} {...mark(i)}>
        <Cell line={left} tone={changed ? "del" : null} modified={r.kind === "replace"} />
        <Cell line={right} tone={changed ? "ins" : null} modified={r.kind === "replace"} />
      </tr>
    );
  });
}

function InlineRow({
  sign,
  left,
  right,
  line,
  tone,
  modified,
  ...rest
}: {
  sign: string;
  left?: number;
  right?: number;
  line: DiffLine;
  tone: "del" | "ins" | null;
  modified?: boolean;
  "data-block"?: number;
  className?: string;
}) {
  return (
    <tr data-kind={tone ?? "equal"} {...rest}>
      <td className="w-10 px-2 text-end text-muted-foreground select-none">{left}</td>
      <td className="w-10 border-e px-2 text-end text-muted-foreground select-none">{right}</td>
      <td className={cn("px-2 break-all whitespace-pre-wrap", tone && ROW_BG[modified ? "mod" : tone])}>
        <span className="me-2 text-muted-foreground select-none">{sign}</span>
        <Content line={line} tone={tone} modified={modified} />
      </td>
    </tr>
  );
}

function InlineRows({ rows, skip, mark }: { rows: DiffRow[]; skip: (n: number) => ReactNode; mark: RowMark }) {
  return rows.flatMap((r, i) => {
    switch (r.kind) {
      case "skip":
        return [<tr key={i}>{skip(r.count)}</tr>];
      case "equal":
        return [<InlineRow key={i} sign=" " left={r.left.n} right={r.right.n} line={r.left} tone={null} />];
      case "delete":
        return [<InlineRow key={i} sign="-" left={r.left.n} line={r.left} tone="del" {...mark(i)} />];
      case "insert":
        return [<InlineRow key={i} sign="+" right={r.right.n} line={r.right} tone="ins" {...mark(i)} />];
      case "replace": {
        const { className } = mark(i);
        return [
          <InlineRow key={`${i}-d`} sign="-" left={r.left.n} line={r.left} tone="del" modified {...mark(i)} />,
          <InlineRow
            key={`${i}-i`}
            sign="+"
            right={r.right.n}
            line={r.right}
            tone="ins"
            modified
            className={className}
          />,
        ];
      }
    }
  });
}

/** How tall each row is drawn, in lines: a replaced row takes two in the inline view. */
const rowWeight = (r: DiffRow, view: View) => (view === "inline" && r.kind === "replace" ? 2 : 1);

const MARK_COLOR = { delete: "bg-destructive", insert: "bg-success", replace: "bg-warning" } as const;

export default function TextDiff() {
  const t = useTranslations("tools.text-diff");
  const tc = useTranslations("common");
  const [left, setLeft] = useToolInput("text-diff", "");
  const [right, setRight] = useToolInput("text-diff", "", { field: "right" });
  const [view, setView] = useToolOption<View>("text-diff", "view", "split", ["split", "inline"]);
  const [ignoreWhitespace, setIgnoreWhitespace] = useToolOption("text-diff", "ignoreWhitespace", false);
  const [ignoreCase, setIgnoreCase] = useToolOption("text-diff", "ignoreCase", false);
  const [onlyChanges, setOnlyChanges] = useToolOption("text-diff", "onlyChanges", false);
  const l = useDebounced(left, 250);
  const r = useDebounced(right, 250);

  const computing = useMemo<Promise<DiffResult | { error: string }> | null>(
    () =>
      l.trim() || r.trim()
        ? runDiffInWorker({
            left: l,
            right: r,
            ignoreWhitespace,
            ignoreCase,
            context: onlyChanges ? 3 : undefined,
          }).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }))
        : null,
    [l, r, ignoreWhitespace, ignoreCase, onlyChanges],
  );
  const { value: result } = useSettled(computing);
  const diff = computing && result && !("error" in result) ? result : null;

  // Change navigation: the blocks to jump between, the one being viewed (reset when the
  // diff changes) and where each one sits in the panel, for the markers beside the scrollbar.
  const blocks = useMemo(() => (diff ? changeBlocks(diff.rows) : []), [diff]);
  // Lines added, removed and modified, worded and coloured like the JSON diff's summary
  const counts = useMemo(() => {
    const n = { replace: 0, insert: 0, delete: 0 };
    for (const row of diff?.rows ?? []) if (row.kind in n) n[row.kind as keyof typeof n]++;
    return [
      { key: "addedLines" as const, color: "text-success", count: n.insert },
      { key: "removedLines" as const, color: "text-destructive", count: n.delete },
      { key: "modifiedLines" as const, color: "text-warning", count: n.replace },
    ];
  }, [diff]);
  const [nav, setNav] = useState<{ rows: DiffRow[] | null; index: number }>({ rows: null, index: -1 });
  const current = diff && nav.rows === diff.rows ? nav.index : -1;
  const scrollRef = useRef<HTMLDivElement>(null);
  const markers = useMemo(() => {
    if (!diff) return [];
    const before: number[] = [];
    let total = 0;
    for (const row of diff.rows) {
      before.push(total);
      total += rowWeight(row, view);
    }
    return blocks.map((b) => ({
      kind: b.kind,
      top: (before[b.start] / total) * 100,
      height: ((before[b.end] + rowWeight(diff.rows[b.end], view) - before[b.start]) / total) * 100,
    }));
  }, [diff, blocks, view]);
  const blockStarts = useMemo(() => new Map(blocks.map((b, i) => [b.start, i])), [blocks]);
  const mark: RowMark = (i) => {
    const block = blocks[current];
    return {
      "data-block": blockStarts.get(i),
      className: block && i >= block.start && i <= block.end ? CURRENT : undefined,
    };
  };
  const goTo = (index: number) => {
    if (!diff || !blocks.length) return;
    const i = (index + blocks.length) % blocks.length;
    setNav({ rows: diff.rows, index: i });
    const box = scrollRef.current;
    const row = box?.querySelector(`[data-block="${i}"]`);
    if (!box || !row) return;
    // A third of the way down, so the lines before the change are visible too
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    // Instant: a smooth scroll across thousands of lines takes seconds
    box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3) });
  };

  const skip = (count: number) => (
    <td
      colSpan={view === "split" ? 4 : 3}
      className="bg-muted/50 px-3 py-0.5 text-center text-xs text-muted-foreground"
    >
      {t("hidden", { count })}
    </td>
  );

  return (
    <ToolShell
      toolId="text-diff"
      inputLabel={`${t("original")} · ${t("modified")}`}
      outputLabel={t("differences")}
      defaultInputSize={40}
      onExample={() => {
        setLeft(LEFT);
        setRight(RIGHT);
      }}
      onClear={() => {
        setLeft("");
        setRight("");
      }}
      onSwap={() => {
        setLeft(right);
        setRight(left);
      }}
      outputCopy={left !== right ? () => unifiedPatch(left, right) : undefined}
      outputOptions={
        <>
          <Segmented
            label={t("view")}
            value={view}
            onChange={setView}
            options={[
              { value: "split", label: t("split") },
              { value: "inline", label: t("inline") },
            ]}
          />
          <ToolbarSwitch label={t("ignoreWhitespace")} checked={ignoreWhitespace} onChange={setIgnoreWhitespace} />
          <ToolbarSwitch label={t("ignoreCase")} checked={ignoreCase} onChange={setIgnoreCase} />
          <ToolbarSwitch label={t("onlyChanges")} checked={onlyChanges} onChange={setOnlyChanges} />
        </>
      }
      input={
        <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-2">
          <div className="flex min-h-0 flex-col border-b">
            <EditorHeader label={t("original")} copy={left} actions={<FileOpenButton onText={setLeft} />} />
            <FileDrop onText={setLeft} className="min-h-0 flex-1">
              <CodeEditor value={left} onChange={setLeft} ariaLabel={t("original")} placeholder={t("placeholder")} />
            </FileDrop>
          </div>
          <div className="flex min-h-0 flex-col">
            <EditorHeader label={t("modified")} copy={right} actions={<FileOpenButton onText={setRight} />} />
            <FileDrop onText={setRight} className="min-h-0 flex-1">
              <CodeEditor value={right} onChange={setRight} ariaLabel={t("modified")} placeholder={t("placeholder")} />
            </FileDrop>
          </div>
        </div>
      }
      output={
        !computing ? (
          <p className="p-4 text-sm text-muted-foreground">{tc("emptyHint")}</p>
        ) : result && "error" in result ? (
          <p role="alert" className="flex items-center gap-2 p-4 text-sm text-destructive">
            <CircleAlert className="size-4" aria-hidden />
            {result.error}
          </p>
        ) : !diff ? null : diff.identical ? (
          <p role="status" className="flex items-center gap-2 p-4 text-sm text-success" data-testid="diff-summary">
            <CircleCheck className="size-4" aria-hidden />
            {t("identical")}
          </p>
        ) : (
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex shrink-0 items-center gap-2 border-b px-3 py-1">
              <p role="status" className="flex min-w-0 flex-1 flex-wrap gap-3 text-xs" data-testid="diff-summary">
                {counts.map((c) => (
                  <span key={c.key} className={c.color}>
                    {t(c.key, { count: c.count })}
                  </span>
                ))}
              </p>
              <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
                {current < 0
                  ? t("changes", { count: blocks.length })
                  : t("changeOf", { current: current + 1, total: blocks.length })}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t("prevChange")}
                title={t("prevChange")}
                onClick={() => goTo(current < 0 ? blocks.length - 1 : current - 1)}
              >
                <ChevronUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t("nextChange")}
                title={t("nextChange")}
                onClick={() => goTo(current + 1)}
              >
                <ChevronDown />
              </Button>
            </div>
            <div className="flex min-h-0 flex-1">
              <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse font-mono text-[13px] leading-5" data-testid="diff-table">
                  <tbody>
                    {view === "split" ? (
                      <SplitRows rows={diff.rows} skip={skip} mark={mark} />
                    ) : (
                      <InlineRows rows={diff.rows} skip={skip} mark={mark} />
                    )}
                  </tbody>
                </table>
              </div>
              {/* Where the changes are in the whole text; a click jumps to one. */}
              <div className="relative w-3 shrink-0 border-s bg-muted/30" data-testid="diff-markers">
                {markers.map((m, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={t("changeOf", { current: i + 1, total: blocks.length })}
                    title={t("changeOf", { current: i + 1, total: blocks.length })}
                    onClick={() => goTo(i)}
                    className={cn(
                      "absolute inset-x-0.5 min-h-1 rounded-sm opacity-80 hover:opacity-100",
                      MARK_COLOR[m.kind],
                      i === current && "inset-x-0 opacity-100 ring-1 ring-foreground",
                    )}
                    style={{ top: `${m.top}%`, height: `${m.height}%` }}
                  />
                ))}
              </div>
            </div>
          </div>
        )
      }
    />
  );
}
