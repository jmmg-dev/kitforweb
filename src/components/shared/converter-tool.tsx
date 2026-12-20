"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { CircleAlert, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ToolId } from "@/config/tools";
import { useSettled } from "@/hooks/use-settled";
import { useDebounced } from "@/hooks/use-debounced";
import { useToolInput } from "@/hooks/use-tool-input";
import { handoff } from "@/lib/handoff";
import type { DataKind } from "@/lib/utils/detect/detectors";
import { errorMessage, fail, translated, type ConvertResult } from "@/lib/utils/convert/result";
import { cn } from "cn";
import { CodeEditor, type EditorDiagnostic, type EditorLanguage } from "./code-editor";
import { FileDrop, FileOpenButton } from "./file-drop";
import { ToolShell } from "./tool-shell";

export interface ConverterSide {
  label: string;
  language?: EditorLanguage;
  /** Detector kinds this side reads: content handed over with one of them opens in this direction. */
  kinds?: DataKind[];
}

export interface ConverterDirection {
  input: ConverterSide;
  output: ConverterSide;
}

export interface ConverterToolProps {
  toolId: ToolId;
  /** One direction, or two for A ↔ B converters (Swap flips them). */
  directions: [ConverterDirection] | [ConverterDirection, ConverterDirection];
  /** Must be stable (useCallback) or it re-runs on every render. */
  convert: (input: string, direction: number) => ConvertResult | Promise<ConvertResult>;
  /** A string, or a function that may load it (e.g. a file from public/examples/). */
  example: string | ((direction: number) => string | Promise<string>);
  toolbar?: ReactNode | ((direction: number) => ReactNode);
  /** Options of the result, shown in its panel. */
  outputOptions?: ReactNode | ((direction: number) => ReactNode);
  placeholder?: string | ((direction: number) => string);
  fileAccept?: string;
  wrapOutput?: boolean;
  /** Replaces the default read-only editor in the output panel. */
  renderOutput?: (output: string, direction: number) => ReactNode;
  outputActions?: ReactNode;
  /** Extra content under the input editor (options that belong to the input). */
  inputFooter?: ReactNode;
  defaultInputSize?: number;
  debounce?: number;
}

function runSafely(
  convert: ConverterToolProps["convert"],
  input: string,
  direction: number,
): ConvertResult | Promise<ConvertResult> {
  try {
    const r = convert(input, direction);
    return r instanceof Promise ? r.catch((e: unknown) => fail(errorMessage(e))) : r;
  } catch (e) {
    return fail(errorMessage(e));
  }
}

/** Shared skeleton for every "paste on the left, get it converted on the right" tool. */
export function ConverterTool({
  toolId,
  directions,
  convert,
  example,
  toolbar,
  outputOptions,
  placeholder,
  fileAccept,
  wrapOutput = false,
  renderOutput,
  outputActions,
  inputFooter,
  defaultInputSize,
  debounce = 200,
}: ConverterToolProps) {
  const tc = useTranslations("common");
  const tj = useTranslations("jsonErrors");
  const tx = useTranslations("xmlErrors");
  const ti = useTranslations("inputErrors");
  const [input, setInput] = useToolInput(toolId, "");
  // Remembered with the input, which only makes sense in its direction. Content from the smart
  // detector opens in the one whose input reads its kind instead (YAML → JSON).
  const [savedDirection, setSavedDirection] = useToolInput(toolId, "0", {
    field: "direction",
    initial: () => {
      if (handoff.peek(toolId) === undefined) return null;
      const kind = handoff.peekKind(toolId);
      const i = kind ? directions.findIndex((d) => d.input.kinds?.includes(kind)) : -1;
      return String(Math.max(i, 0));
    },
  });
  const direction = directions[Number(savedDirection)] ? Number(savedDirection) : 0;
  const debounced = useDebounced(input, debounce);
  const current = useMemo(
    () => (debounced.trim() ? runSafely(convert, debounced, direction) : null),
    [debounced, direction, convert],
  );
  const { value: result, pending } = useSettled(current);
  const side = directions[direction] ?? directions[0];
  const output = result?.ok ? result.output : "";
  const exampleFor = (d: number) => (typeof example === "function" ? example(d) : example);

  // A JSON or XML syntax error is translated and marked in the input, like in the JSON Formatter.
  // "xmlErrors" and "inputErrors" are only loaded by the tools that return their codes (`messages` in the registry).
  const errorText = useCallback(
    (r: Extract<ConvertResult, { ok: false }>) => translated({ ...r, text: r.error }, [tj, tx, ti]),
    [tj, tx, ti],
  );
  const inputDiagnostics = useMemo<EditorDiagnostic[]>(
    () =>
      result && !result.ok && result.offset !== undefined && debounced === input
        ? [{ from: result.offset, to: result.offset + (result.length ?? 1), message: errorText(result) }]
        : [],
    [result, debounced, input, errorText],
  );

  return (
    <ToolShell
      toolId={toolId}
      inputLabel={side.input.label}
      outputLabel={side.output.label}
      defaultInputSize={defaultInputSize}
      onExample={async () => setInput(await exampleFor(direction))}
      onClear={() => setInput("")}
      onSwap={
        directions.length === 2
          ? () => {
              if (output) setInput(output);
              setSavedDirection(direction === 0 ? "1" : "0");
            }
          : output
            ? () => setInput(output)
            : undefined
      }
      inputCopy={input}
      outputCopy={output}
      toolbar={typeof toolbar === "function" ? toolbar(direction) : toolbar}
      outputOptions={typeof outputOptions === "function" ? outputOptions(direction) : outputOptions}
      inputActions={<FileOpenButton accept={fileAccept} onText={setInput} />}
      outputActions={outputActions}
      input={
        <div className="flex h-full min-h-0 flex-col">
          <FileDrop onText={setInput} className="min-h-0 flex-1">
            <CodeEditor
              value={input}
              onChange={setInput}
              language={side.input.language}
              ariaLabel={side.input.label}
              diagnostics={inputDiagnostics}
              placeholder={typeof placeholder === "function" ? placeholder(direction) : placeholder}
            />
          </FileDrop>
          {inputFooter}
        </div>
      }
      output={
        <div
          className={cn("flex h-full min-h-0 flex-col transition-opacity", pending && "opacity-60")}
          aria-busy={pending}
        >
          {!debounced.trim() || result === undefined ? (
            <p className="p-4 text-sm text-muted-foreground">{pending ? tc("working") : tc("emptyHint")}</p>
          ) : result === null ? (
            <p className="p-4 text-sm text-muted-foreground">{tc("emptyHint")}</p>
          ) : !result.ok ? (
            <div role="alert" className="flex items-start gap-2 p-4 text-sm text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p className="font-mono text-[13px] whitespace-pre-wrap">
                {result.line !== undefined && (
                  <span className="me-2 text-muted-foreground">
                    {tc("position", { line: result.line, column: result.column ?? 1 })}
                  </span>
                )}
                {errorText(result)}
              </p>
            </div>
          ) : (
            <>
              {result.notes && result.notes.length > 0 && (
                <p role="status" className="shrink-0 border-b px-3 py-1.5 font-mono text-xs text-muted-foreground">
                  {result.notes.join(" · ")}
                </p>
              )}
              {result.warnings && result.warnings.length > 0 && (
                <ul
                  className="shrink-0 space-y-1 border-b bg-warning/10 px-3 py-2 text-xs text-warning"
                  data-testid="converter-warnings"
                >
                  {result.warnings
                    .map((w) => translated(w, [ti]))
                    .map((w) => (
                      <li key={w} className="flex items-start gap-2">
                        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        {w}
                      </li>
                    ))}
                </ul>
              )}
              <div className="min-h-0 flex-1" data-testid="converter-output">
                {renderOutput ? (
                  renderOutput(result.output, direction)
                ) : (
                  <CodeEditor
                    value={result.output}
                    language={side.output.language}
                    readOnly
                    lineWrapping={wrapOutput}
                    ariaLabel={side.output.label}
                    reportStatus={false}
                  />
                )}
              </div>
            </>
          )}
        </div>
      }
    />
  );
}
