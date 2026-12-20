import { z } from "zod";
import { describeNode } from "@/lib/utils/regex/describe";
import { explain } from "@/lib/utils/regex/explain";
import { exportRegex, toLiteral, type ExportTarget } from "@/lib/utils/regex/export";
import { libraryPatterns } from "@/lib/utils/regex/library";
import { parseRegex } from "@/lib/utils/regex/parse";
import { runRegexTest } from "@/lib/utils/regex/tester";
import { parseSchema, toMermaidEr } from "@/lib/utils/sql/er";
import { formatSql, minifySql, SQL_DIALECTS, unclosedComment } from "@/lib/utils/sql/format";
import { CASE_LABELS, convertCase } from "@/lib/utils/text/case";
import { caseStyles, detectCase } from "@/lib/utils/text/case-style";
import { computeDiff, unifiedPatch } from "@/lib/utils/text/diff";
import { converted, defineTool, flag, indentation, text } from "../define";

const MAX_MATCHES = 100;
const EXPORTS = ["js", "ts", "html", "zod", "angular", "python"] as const satisfies readonly ExportTarget[];
const flags = z
  .string()
  .regex(/^[dgimsuvy]*$/, "Valid flags: d g i m s u v y")
  .optional();

export const sqlFormatter = defineTool({
  description: "Validate and format SQL for a dialect, or minify it.",
  input: {
    sql: text("The SQL code."),
    mode: z.enum(["format", "minify"]).optional().describe("Default: format."),
    dialect: z.enum(SQL_DIALECTS).optional().describe("Default: postgresql."),
    keyword_case: z.enum(["upper", "lower", "preserve"]).optional().describe("Default: upper."),
    indent: indentation,
  },
  run({ sql, mode = "format", dialect = "postgresql", keyword_case: keywordCase = "upper", indent = "2" }, context) {
    const link = { main: sql, mode, dialect, keywordCase, indent };
    if (mode === "format") {
      const result = formatSql(sql, { dialect, keywordCase, indent: indent === "4" ? 4 : 2 });
      return converted(result, { lang: "sql", link, context });
    }
    const open = unclosedComment(sql);
    if (open)
      return { valid: false, lines: [context.error({ ...open, error: context.page("unclosedComment") })], link };
    return { valid: true, code: [{ lang: "sql", text: minifySql(sql) }], link };
  },
});

export const sqlEr = defineTool({
  description:
    "Turn the CREATE TABLE statements of a SQL schema into an entity-relationship diagram: tables, keys and relations, as Mermaid code and as a picture on the page.",
  input: { sql: text("The CREATE TABLE and ALTER TABLE statements.") },
  run({ sql }, { page }) {
    const link = { main: sql, view: "diagram" };
    const schema = parseSchema(sql);
    if (!schema.tables.length) return { valid: false, lines: [page("noTables")], link };
    return {
      valid: true,
      lines: [page("summary", { tables: schema.tables.length, relations: schema.relations.length })],
      code: [{ lang: "mermaid", text: toMermaidEr(schema) }],
      link,
    };
  },
});

export const textDiff = defineTool({
  description: "Compare two texts or versions of a file line by line. Returns a unified patch.",
  input: {
    left: text("Original text."),
    right: text("Modified text."),
    ignore_whitespace: flag("Ignore changes in spaces."),
    ignore_case: flag("Ignore upper and lower case."),
  },
  run({ left, right, ignore_whitespace: ignoreWhitespace = false, ignore_case: ignoreCase = false }, { t, page }) {
    const link = { main: left, right, ignoreWhitespace, ignoreCase };
    const { added, removed, identical } = computeDiff({ left, right, ignoreWhitespace, ignoreCase });
    if (identical) return { lines: [page("identical")], link };
    return {
      lines: [t("lineChanges", { added, removed })],
      code: [{ lang: "diff", text: unifiedPatch(left, right) }],
      link,
    };
  },
});

export const regexTester = defineTool({
  description:
    "Test a JavaScript regular expression against sample texts and explain it part by part. Call it with every regular expression you write, with lines that must match and lines that must not.",
  input: {
    pattern: text("The pattern, without the / delimiters."),
    flags: flags.describe("Several can be combined, such as gi."),
    tests: text("Sample texts, one per line."),
    mode: z
      .enum(["lines", "text"])
      .optional()
      .describe('"lines" (default) tests every line on its own; "text", the whole text at once.'),
  },
  run({ pattern: source, flags: f = "", tests, mode = "lines" }, { page, shared }) {
    const link = { main: source, flags: f, tests, mode };
    const r = runRegexTest({ source, flags: f, text: tests, mode, maxMatches: MAX_MATCHES });
    if (!r.ok) return { valid: false, lines: [r.error], link };
    const parsed = parseRegex(source, f);
    const regex = shared("regex");
    const parts = parsed.ok
      ? explain(parsed.nodes).map((i) => {
          const part =
            i.branch === undefined
              ? `${i.source}  ${describeNode(i.node, regex)}`
              : regex("explain.branch", { n: i.branch + 1 });
          return `${"  ".repeat(i.depth)}${part}`;
        })
      : [];
    return {
      valid: true,
      code: [
        {
          lang: "text",
          title: toLiteral(source, f),
          text: r.lines
            .map(({ line, matched, matches }) => {
              if (!matched) return `✗ ${line}`;
              return `✓ ${line}  → ${matches.map((m) => JSON.stringify(m.named ? { text: m.text, ...m.named } : m.text)).join(", ")}`;
            })
            .join("\n"),
        },
        ...(parts.length ? [{ lang: "text", title: page("explanation"), text: parts.join("\n") }] : []),
      ],
      link,
    };
  },
});

export const regexBuilder = defineTool({
  description: "Open a JavaScript regular expression as visual blocks and export it to another language or library.",
  input: {
    pattern: text("The pattern, without the / delimiters."),
    flags,
    target: z.enum(EXPORTS).optional().describe("Language of the exported code (default js)."),
  },
  run({ pattern: source, flags: f = "", target = "js" }) {
    const link = { main: source, flags: f, target };
    const parsed = parseRegex(source, f);
    if (!parsed.ok) return { valid: false, lines: [parsed.error], link };
    return { valid: true, code: [{ lang: "text", text: exportRegex(source, f, target) }], link };
  },
});

export const regexLibrary = defineTool({
  description: `Get a tested regular expression for a common format: ${libraryPatterns.map((p) => p.id).join(", ")}.`,
  input: {
    id: z.enum(libraryPatterns.map((p) => p.id) as [string, ...string[]]).describe("The format."),
    target: z.enum(EXPORTS).optional().describe("Language of the exported code (default js)."),
  },
  run({ id, target = "js" }, { t }) {
    const pattern = libraryPatterns.find((p) => p.id === id) ?? libraryPatterns[0];
    return {
      lines: [
        t("matches", { list: pattern.valid.join(", ") }),
        t("doesNotMatch", { list: pattern.invalid.join(", ") }),
      ],
      code: [{ lang: "text", text: exportRegex(pattern.source, pattern.flags, target) }],
      link: { selectedId: pattern.id, target },
    };
  },
});

export const caseConverter = defineTool({
  description: "Convert names or sentences to camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE and others.",
  input: {
    text: text("One name or sentence, or several, one per line."),
    style: z.enum(caseStyles).optional().describe("Only this style. Leave it out to get all of them."),
  },
  run({ text: main, style }, { t }) {
    const detected = detectCase(main.trim());
    return {
      lines: detected ? [t("inputStyle", { style: CASE_LABELS[detected] })] : [],
      code: (style ? [style] : caseStyles).map((s) => ({
        lang: "text",
        title: CASE_LABELS[s],
        text: convertCase(main, s),
      })),
      link: { main },
    };
  },
});
