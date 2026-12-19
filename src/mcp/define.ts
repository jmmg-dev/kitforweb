import { z } from "zod";
import type { Locale } from "@/i18n/routing";
import type { ConvertResult } from "@/lib/utils/convert/result";
import type { ToolLinkData } from "@/lib/utils/share/tool-link";

/** Size limit of a request to the server, in kilobytes. */
export const MAX_KB = 100;

export interface CodeBlock {
  lang: string;
  text: string;
  title?: string;
}

/** What a tool answers. The server adds the signature and the link to the page. */
export interface McpOutcome {
  /** false: the input has errors. Left out when there is nothing to validate. */
  valid?: boolean;
  /** Plain lines: the errors, or what there is to know about the result. */
  lines?: string[];
  code?: CodeBlock[];
  /**
   * State the page opens with: names and values of the tool's useToolInput and useToolOption
   * fields. A converter also sets "direction" ("0" or "1"), so it opens the way it was used.
   */
  link?: ToolLinkData;
}

export interface McpContext {
  locale: Locale;
  /** Message of a failed conversion, with its position. JSON and XML errors come translated. */
  error: (result: Omit<Extract<ConvertResult, { ok: false }>, "ok">) => string;
}

export interface McpTool {
  /** When to use it and what it returns, for the model. */
  description: string;
  input: z.ZodRawShape;
  run: (args: Record<string, unknown>, context: McpContext) => McpOutcome | Promise<McpOutcome>;
}

/** Types `run` with the arguments of `input`. */
export function defineTool<Shape extends z.ZodRawShape>(tool: {
  description: string;
  input: Shape;
  run: (args: z.infer<z.ZodObject<Shape>>, context: McpContext) => McpOutcome | Promise<McpOutcome>;
}): McpTool {
  return tool as unknown as McpTool;
}

export const text = (description: string) =>
  z
    .string()
    .min(1)
    .max(MAX_KB * 1000)
    .describe(description);
export const flag = (description: string) => z.boolean().optional().describe(description);
export const indentation = z.enum(["2", "4"]).optional().describe("Spaces per level (default 2).");

/** Outcome of a converter: the result in a code block, or its error. */
export function converted(
  result: ConvertResult,
  { lang, title, link, context }: { lang: string; title?: string; link: ToolLinkData; context: McpContext },
): McpOutcome {
  if (!result.ok) return { valid: false, lines: [context.error(result)], link };
  return {
    valid: true,
    lines: [...(result.warnings ?? []), ...(result.notes ?? [])],
    code: [{ lang, title, text: result.output }],
    link,
  };
}

/** A tool whose content must not leave the browser: the page opens with its options, without the secret. */
export const onPage = (what: string, link: ToolLinkData = {}): McpOutcome => ({
  lines: [`${what} It is done only on the page, in the user's browser: do not ask for the content or send it here.`],
  link,
});
