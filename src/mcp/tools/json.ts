import { z } from "zod";
import { generateSchema, validateJsonSchema } from "@/lib/utils/api/json-schema";
import { schemaErrorText } from "@/lib/utils/api/schema-error-text";
import { schemaToOpenApi, schemaToZod } from "@/lib/utils/api/schema-export";
import { analyzeJson, formatJson, minifyJson, sortKeys } from "@/lib/utils/json/analyze";
import { csvToJson, jsonToCsv } from "@/lib/utils/json/csv";
import { diffJson, summarize } from "@/lib/utils/json/diff";
import { generateMock } from "@/lib/utils/json/mock";
import { parseJsonStrict } from "@/lib/utils/json/parse";
import { jsonToTypes } from "@/lib/utils/json/quicktype";
import { looksLikeTypeScript, tsToJson } from "@/lib/utils/json/ts-to-json";
import { jsonToYaml, yamlToJson } from "@/lib/utils/json/yaml";
import { formatXml, jsonToXml, minifyXml, xmlToJson } from "@/lib/utils/xml/xml";
import { converted, defineTool, flag, indentation, onPage, text, type McpContext } from "../define";

const MAX_DIFF_LINES = 200;
/** Syntax error of a JSON, or null when it is valid. */
function syntaxError(json: string, context: McpContext): string | null {
  const r = parseJsonStrict(json);
  return r.ok || r.result.ok ? null : context.error(r.result);
}

const inline = (value: unknown) => JSON.stringify(value) ?? "undefined";

export const jsonFormat = defineTool({
  description:
    "Validate JSON and format or minify it, optionally with its keys sorted. Returns every syntax error with its line and column, or the resulting JSON.",
  input: {
    json: text("The JSON to validate, exactly as the user has it: do not fix it first."),
    mode: z.enum(["format", "minify"]).optional().describe("Default: format."),
    indent: z.enum(["2", "4", "tab"]).optional().describe("Default: 2 spaces."),
    sort_keys: flag("Sort the keys of every object alphabetically."),
    view: z.enum(["code", "tree"]).optional().describe("How the page shows the result (default code)."),
  },
  run({ json, mode = "format", indent = "2", sort_keys: sorted = false, view }, context) {
    const spaces = indent === "tab" ? ("tab" as const) : indent === "4" ? 4 : 2;
    const link = { main: json, mode, indent: spaces, sorted, view };
    const result = analyzeJson(json);
    if (!result.ok)
      return { valid: false, lines: result.issues.map((i) => context.error({ ...i, error: i.code })), link };
    const value = sorted ? sortKeys(result.value) : result.value;
    const output = mode === "minify" ? minifyJson(value) : formatJson(value, spaces);
    return { valid: true, code: [{ lang: "json", text: output }], link };
  },
});

export const jsonDiff = defineTool({
  description:
    "Compare two JSON documents by structure, ignoring the order of the keys and the formatting. Returns every path added, removed or changed.",
  input: { left: text("Original JSON."), right: text("Modified JSON.") },
  run({ left, right }, context) {
    const link = { left, right };
    const a = parseJsonStrict(left);
    const b = parseJsonStrict(right);
    if (!a.ok || !b.ok) {
      const lines = Object.entries({ original: left, modified: right }).flatMap(([side, json]) => {
        const error = syntaxError(json, context);
        return error ? [context.t("labelled", { label: context.page(side), text: error })] : [];
      });
      return { valid: false, lines, link };
    }
    const entries = diffJson(a.value, b.value);
    if (!entries.length) return { valid: true, lines: [context.page("identical")], link };
    const { added, removed, changed } = summarize(entries);
    const shown = entries.slice(0, MAX_DIFF_LINES).map((e) => {
      if (e.kind === "added") return `+ ${e.path}: ${inline(e.after)}`;
      if (e.kind === "removed") return `- ${e.path}: ${inline(e.before)}`;
      return `~ ${e.path}: ${inline(e.before)} → ${inline(e.after)}`;
    });
    if (entries.length > shown.length) shown.push(context.t("more", { count: entries.length - shown.length }));
    return {
      valid: true,
      lines: [
        [
          context.page("addedCount", { count: added }),
          context.page("removedCount", { count: removed }),
          context.page("changedCount", { count: changed }),
        ].join(", "),
      ],
      code: [{ lang: "diff", text: shown.join("\n") }],
      link,
    };
  },
});

export const jsonSchema = defineTool({
  description:
    'Work with JSON Schema. "validate" checks data against a schema and returns every error with its path; "generate" infers a schema from sample data; "zod" and "openapi" convert a schema into a Zod schema or into OpenAPI components.',
  input: {
    action: z.enum(["validate", "generate", "zod", "openapi"]).describe("What to do."),
    schema: text("The JSON Schema. Required for validate, zod and openapi.").optional(),
    data: text("The JSON data. Required for validate and generate.").optional(),
    openapi_version: z.enum(["3.1", "3.0"]).optional().describe("For openapi (default 3.1)."),
  },
  run({ action, schema = "", data = "", openapi_version: openapiVersion = "3.1" }, context) {
    const { t, page } = context;
    const view = action === "zod" || action === "openapi" ? action : "validation";
    const needsData = action === "validate" || action === "generate";
    if (needsData && !data) return { valid: false, lines: [t("required", { name: "data" })] };
    if (action === "generate") {
      const r = generateSchema(data);
      if (!r.ok) return { valid: false, lines: [syntaxError(data, context) ?? r.message], link: { data, view } };
      return { valid: true, code: [{ lang: "json", text: r.schema }], link: { main: r.schema, data, view } };
    }
    if (!schema) return { valid: false, lines: [t("required", { name: "schema" })] };
    const link = { main: schema, data, view, openapiVersion };
    if (action === "validate") {
      const r = validateJsonSchema(schema, data);
      if (!r.ok) {
        const reason = syntaxError(r.error === "data" ? data : schema, context) ?? r.message;
        return { valid: false, lines: [`${page(`errors.${r.error}`)} ${reason}`], link };
      }
      if (r.valid) return { valid: true, lines: [page("valid")], link };
      return {
        valid: false,
        lines: r.errors.map((e) => t("labelled", { label: e.path || "(root)", text: schemaErrorText(e, page) })),
        link,
      };
    }
    const r = action === "zod" ? schemaToZod(schema) : schemaToOpenApi(schema, openapiVersion);
    if (!r.ok) return { valid: false, lines: [page(`exportErrors.${r.error}`)], link };
    return {
      valid: true,
      lines: r.skipped.length ? [t("withoutEquivalent", { list: r.skipped.join(", ") })] : [],
      code: [{ lang: action === "zod" ? "typescript" : "yaml", text: r.code }],
      link,
    };
  },
});

export const jsonMock = defineTool({
  description:
    "Generate mock data from a sample JSON: records with the same shape and realistic values by field name (names, emails, dates, ids).",
  input: {
    json: text("A sample object, or an array of them, in JSON."),
    count: z.number().int().min(1).max(100).optional().describe("Records to generate (default 5)."),
    seed: z.number().int().min(0).max(999_999).optional().describe("The same seed always returns the same data."),
  },
  run({ json, count = 5, seed = 1 }, context) {
    const link = { main: json, count: String(count), seed };
    return converted(generateMock(json, { count, seed }), { lang: "json", link, context });
  },
});

export const jsonToTs = defineTool({
  description:
    "Convert between JSON and TypeScript in both directions: types inferred from a sample JSON, or a sample JSON generated from interfaces, types and enums.",
  input: {
    to: z
      .enum(["typescript", "json"])
      .describe('Target: "typescript" when the input is JSON, "json" when the input is TypeScript.'),
    input: text("The JSON or the TypeScript declarations to convert."),
    root_name: z.string().min(1).max(100).optional().describe("Name of the root type (default Root)."),
    declaration: z.enum(["interface", "type"]).optional().describe("Only to TypeScript (default interface)."),
    readonly: flag("Only to TypeScript: readonly properties."),
    include_optional: flag("Only to JSON: include the optional properties (default true)."),
  },
  async run(args, context) {
    const { to, input, root_name: rootName = "Root", declaration: kind = "interface", readonly = false } = args;
    if (to === "json") {
      const includeOptional = args.include_optional ?? true;
      const link = { main: input, direction: "1", rootName, includeOptional };
      const result = tsToJson(input, { rootName, includeOptional });
      return converted(result, { lang: "json", title: "TypeScript → JSON", link, context });
    }
    const link = { main: input, direction: "0", rootName, kind, readonly };
    if (looksLikeTypeScript(input)) return { valid: false, lines: [context.t("isTypeScript")] };
    const result = await jsonToTypes({
      json: input,
      target: "typescript",
      rootName,
      preferTypes: kind === "type",
      readonly,
    });
    return converted(result, { lang: "typescript", title: "JSON → TypeScript", link, context });
  },
});

const DELIMITERS = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" } as const;

export const jsonCsv = defineTool({
  description: "Convert between JSON and CSV in both directions. Nested objects become columns such as address.city.",
  input: {
    to: z.enum(["csv", "json"]).describe('Target: "csv" when the input is JSON, "json" when the input is CSV.'),
    input: text("The JSON array or the CSV to convert."),
    delimiter: z
      .enum(["auto", "comma", "semicolon", "tab", "pipe"])
      .optional()
      .describe("Column separator (default auto: detected when reading, comma when writing)."),
  },
  run({ to, input, delimiter: name = "auto" }, context) {
    const delimiter = name === "auto" ? "auto" : DELIMITERS[name];
    const toJson = to === "json";
    const link = { main: input, direction: toJson ? "1" : "0", delimiter };
    const result = toJson ? csvToJson(input, delimiter) : jsonToCsv(input, delimiter === "auto" ? "," : delimiter);
    return converted(result, { lang: to, title: toJson ? "CSV → JSON" : "JSON → CSV", link, context });
  },
});

export const jsonYaml = defineTool({
  description: "Convert between JSON and YAML in both directions, and validate the input.",
  input: {
    to: z.enum(["yaml", "json"]).describe('Target: "yaml" when the input is JSON, "json" when the input is YAML.'),
    input: text("The JSON or the YAML to convert."),
    indent: indentation,
  },
  run({ to, input, indent = "2" }, context) {
    const toJson = to === "json";
    const link = { main: input, direction: toJson ? "1" : "0", indent };
    const result = toJson ? yamlToJson(input, Number(indent)) : jsonToYaml(input, Number(indent));
    return converted(result, { lang: to, title: toJson ? "YAML → JSON" : "JSON → YAML", link, context });
  },
});

export const envJson = defineTool({
  description:
    "Get the page that converts between a .env file and JSON, in the right direction and with its options set. It does not take the file, which holds secrets.",
  input: {
    to: z.enum(["json", "env"]).describe('Target: "json" for .env → JSON, "env" for JSON → .env.'),
    typed: flag("Only to JSON: numbers, booleans and null with their type."),
    nest: flag("Only to JSON: DB__HOST becomes a nested object."),
    uppercase: flag("Only to .env: variable names in upper case (default true)."),
  },
  run: ({ to, typed = false, nest = false, uppercase = true }, context) =>
    onPage(context, "pasteFile", { direction: to === "env" ? "1" : "0", typed, nest, uppercase }),
});

export const xmlFormat = defineTool({
  description:
    "Validate XML and format or minify it. Returns the syntax error with its line and column, or the result.",
  input: {
    xml: text("The XML to validate, exactly as the user has it: do not fix it first."),
    mode: z.enum(["format", "minify"]).optional().describe("Default: format."),
    indent: indentation,
  },
  run({ xml, mode = "format", indent = "2" }, context) {
    const result = mode === "minify" ? minifyXml(xml) : formatXml(xml, Number(indent));
    return converted(result, { lang: "xml", link: { main: xml, mode, indent }, context });
  },
});

export const xmlJson = defineTool({
  description: "Convert between XML and JSON in both directions, and validate the input.",
  input: {
    to: z.enum(["json", "xml"]).describe('Target: "json" when the input is XML, "xml" when the input is JSON.'),
    input: text("The XML or the JSON to convert."),
    attribute_prefix: z.string().max(10).optional().describe("Prefix of the keys that are attributes (default @_)."),
    parse_values: flag("Only to JSON: numbers and booleans with their type (default true)."),
  },
  run({ to, input, attribute_prefix: prefix = "@_", parse_values: parseValues = true }, context) {
    const toXml = to === "xml";
    const link = { main: input, direction: toXml ? "1" : "0", prefix, parseValues };
    const result = toXml
      ? jsonToXml(input, { attributePrefix: prefix })
      : xmlToJson(input, { attributePrefix: prefix, parseValues });
    return converted(result, { lang: to, title: toXml ? "JSON → XML" : "XML → JSON", link, context });
  },
});
