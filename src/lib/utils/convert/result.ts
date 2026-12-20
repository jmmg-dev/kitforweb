export type MessageParams = Record<string, string | number>;

/** A warning: text as it comes, or with the code of its translation (a key of "inputErrors"). */
export type ConvertWarning = string | { text: string; code: string; params?: MessageParams };

/** Result of a text conversion: what every converter tool returns. */
export type ConvertResult =
  | { ok: true; output: string; warnings?: ConvertWarning[]; notes?: string[] }
  | {
      ok: false;
      error: string;
      line?: number;
      column?: number;
      /**
       * Error code, so the UI can translate it: a key of the "jsonErrors" messages (JSON syntax),
       * "xmlErrors" (XML syntax) or "inputErrors" (the rest), whose values are in `params`.
       */
      code?: string;
      params?: MessageParams;
      /** Where the problem is in the input, to mark it in the editor. */
      offset?: number;
      length?: number;
    };

export const ok = (output: string, warnings?: ConvertWarning[]): ConvertResult =>
  warnings && warnings.length > 0 ? { ok: true, output, warnings } : { ok: true, output };

/** Successful result with neutral information (sizes, counts…). */
export const okWithNotes = (output: string, notes: string[]): ConvertResult => ({ ok: true, output, notes });

export const fail = (error: string, line?: number, column?: number): ConvertResult =>
  line === undefined ? { ok: false, error } : { ok: false, error, line, column };

/** Failed result whose message has a translation: `code` is a key of the "inputErrors" messages. */
export const failWith = (
  code: string,
  error: string,
  at: { params?: MessageParams; line?: number; column?: number } = {},
): ConvertResult => ({ ok: false, error, code, ...at });

/** A next-intl translator, whatever its namespace. */
export interface Translator {
  (key: string, params?: MessageParams): string;
  has: (key: string) => boolean;
}

/** Text of an error or a warning: the translation of its code in the first namespace that has it. */
export function translated(
  message: string | { text: string; code?: string; params?: MessageParams },
  namespaces: Translator[],
): string {
  if (typeof message === "string") return message;
  const { text, code, params } = message;
  const t = code === undefined ? undefined : namespaces.find((n) => n.has(code));
  return t && code !== undefined ? t(code, params) : text;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Runs `fn` and turns any thrown error into a failed result. */
export function attempt(fn: () => ConvertResult): ConvertResult {
  try {
    return fn();
  } catch (e) {
    return fail(errorMessage(e));
  }
}
