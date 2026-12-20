import { failWith, type ConvertResult } from "../convert/result";
import { analyzeJson } from "./analyze";

export type ParsedJson = { ok: true; value: unknown } | { ok: false; result: ConvertResult };

/**
 * Strict JSON parse that reports the first error with its line and column,
 * its code (translated by the UI from the "jsonErrors" messages) and its range.
 */
export function parseJsonStrict(text: string): ParsedJson {
  const analysis = analyzeJson(text);
  if (analysis.ok) return { ok: true, value: analysis.value };
  const first = analysis.issues[0];
  return {
    ok: false,
    result: first
      ? {
          ok: false,
          error: `Invalid JSON: ${first.code}`,
          line: first.line,
          column: first.column,
          code: first.code,
          offset: first.offset,
          length: first.length,
        }
      : failWith("emptyInput", "Empty input"),
  };
}
