/**
 * Exports a JSON Schema as Zod (v4) code or as OpenAPI components (3.1 or
 * 3.0). Keywords with no equivalent are listed so nothing is lost silently.
 */

import { stringify } from "yaml";
import { parseJsonStrict } from "../json/parse";
import { toTypeName } from "../json/type-name";

type Schema = boolean | { [key: string]: unknown };
type Obj = { [key: string]: unknown };

export type ExportResult =
  { ok: true; code: string; skipped: string[] } | { ok: false; error: "invalid-json" | "not-schema" };

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function parseSchema(text: string): { ok: true; schema: Obj } | { ok: false; error: "invalid-json" | "not-schema" } {
  const parsed = parseJsonStrict(text);
  if (!parsed.ok) return { ok: false, error: "invalid-json" };
  return isObj(parsed.value) ? { ok: true, schema: parsed.value } : { ok: false, error: "not-schema" };
}

/** Definitions of the schema ($defs or the draft-07 definitions), by name. */
function definitions(schema: Obj): Record<string, Schema> {
  return {
    ...(isObj(schema.definitions) ? schema.definitions : {}),
    ...(isObj(schema.$defs) ? schema.$defs : {}),
  } as Record<string, Schema>;
}

const refName = (ref: string) => /^#\/(?:\$defs|definitions)\/(.+)$/.exec(ref)?.[1];

// ── Zod ──────────────────────────────────────────────────────────────────────

/** Keywords the Zod export understands; anything else that validates is reported. */
const ZOD_HANDLED = new Set([
  "$schema",
  "$id",
  "$defs",
  "definitions",
  "$ref",
  "$comment",
  "title",
  "description",
  "default",
  "examples",
  "example",
  "deprecated",
  "readOnly",
  "writeOnly",
  "type",
  "nullable",
  "const",
  "enum",
  "anyOf",
  "oneOf",
  "allOf",
  "not",
  "minLength",
  "maxLength",
  "pattern",
  "format",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "items",
  "prefixItems",
  "additionalItems",
  "minItems",
  "maxItems",
  "uniqueItems",
  "contains",
  "minContains",
  "maxContains",
  "properties",
  "required",
  "additionalProperties",
  "minProperties",
  "maxProperties",
  "dependentRequired",
  "contentMediaType",
  "contentEncoding",
  "formatMinimum",
  "formatMaximum",
  "formatExclusiveMinimum",
  "formatExclusiveMaximum",
  // Converted only in their simple forms; the rest is reported where it is read.
  "propertyNames",
  "dependencies",
  "unevaluatedProperties",
  "unevaluatedItems",
]);

/** ISO dates and times compare correctly as strings. */
const FORMAT_LIMITS: Record<string, string> = {
  formatMinimum: ">=",
  formatMaximum: "<=",
  formatExclusiveMinimum: ">",
  formatExclusiveMaximum: "<",
};

const STRING_FORMATS: Record<string, string> = {
  email: "z.email()",
  uri: "z.url()",
  url: "z.url()",
  uuid: "z.uuid()",
  "date-time": "z.iso.datetime({ offset: true })",
  date: "z.iso.date()",
  // JSON Schema times carry a zone (RFC 3339 full-time); z.iso.time() rejects it.
  time: "z.string().regex(/^\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$/i)",
  ipv4: "z.ipv4()",
  ipv6: "z.ipv6()",
};

const IDENT = /^[A-Za-z_$][\w$]*$/;
const key = (k: string) => (IDENT.test(k) ? k : JSON.stringify(k));
const regex = (p: string) => `/${p.replace(/\//g, "\\/")}/`;
const lit = (v: unknown) => JSON.stringify(v);
/** Chained refinements go on their own line, one level deeper than the expression. */
const br = (indent: string) => `\n${indent}  `;

class ZodWriter {
  skipped = new Set<string>();
  constructor(private readonly names: Map<string, string>) {}

  private skip(keyword: string, path: string) {
    this.skipped.add(`${keyword} (${path || "/"})`);
  }

  schema(s: Schema, path: string, indent: string): string {
    if (s === true) return "z.unknown()";
    if (s === false) return "z.never()";
    for (const k of Object.keys(s)) if (!ZOD_HANDLED.has(k)) this.skip(k, path);

    let out = this.base(s, path, indent);
    if (Array.isArray(s.allOf)) {
      for (const [i, part] of s.allOf.entries())
        out = `z.intersection(${out}, ${this.schema(part as Schema, `${path}/allOf/${i}`, indent)})`;
    }
    if (s.not !== undefined) {
      out += `${br(indent)}.refine((v) => !${this.schema(s.not as Schema, `${path}/not`, indent)}.safeParse(v).success)`;
    }
    if (s.nullable === true) out += ".nullable()";
    if (typeof s.description === "string") out += `.describe(${lit(s.description)})`;
    return out;
  }

  private base(s: Obj, path: string, indent: string): string {
    if (typeof s.$ref === "string") {
      const name = refName(s.$ref);
      if (name && this.names.has(name)) return `z.lazy(() => ${this.names.get(name)})`;
      this.skip("$ref", path);
      return "z.unknown()";
    }
    if ("const" in s) return this.literal(s.const);
    if (Array.isArray(s.enum)) {
      const values = s.enum;
      if (values.length === 1) return this.literal(values[0]);
      if (values.every((v) => typeof v === "string")) return `z.enum([${values.map(lit).join(", ")}])`;
      return `z.union([${values.map((v) => this.literal(v)).join(", ")}])`;
    }
    const union = Array.isArray(s.anyOf) ? s.anyOf : Array.isArray(s.oneOf) ? s.oneOf : null;
    if (union) {
      const kw = Array.isArray(s.anyOf) ? "anyOf" : "oneOf";
      const parts = union.map((u, i) => this.schema(u as Schema, `${path}/${kw}/${i}`, indent));
      return parts.length === 1 ? parts[0] : `z.union([${parts.join(", ")}])`;
    }

    const types = Array.isArray(s.type)
      ? (s.type as string[])
      : typeof s.type === "string"
        ? [s.type]
        : this.guessTypes(s);
    if (types.length === 0) return "z.unknown()";
    const nonNull = types.filter((t) => t !== "null");
    const parts = nonNull.map((t) => this.typed(t, s, path, indent));
    const main = parts.length === 0 ? "z.null()" : parts.length === 1 ? parts[0] : `z.union([${parts.join(", ")}])`;
    return nonNull.length < types.length && parts.length > 0 ? `${main}.nullable()` : main;
  }

  private guessTypes(s: Obj): string[] {
    if (s.properties || s.additionalProperties !== undefined || s.required) return ["object"];
    if (s.items !== undefined || s.prefixItems) return ["array"];
    if (s.minLength !== undefined || s.maxLength !== undefined || s.pattern || s.format) return ["string"];
    if (s.minimum !== undefined || s.maximum !== undefined || s.multipleOf !== undefined) return ["number"];
    return [];
  }

  private literal(v: unknown): string {
    if (v === null) return "z.null()";
    if (typeof v === "object") return `z.unknown().refine((v) => JSON.stringify(v) === ${lit(JSON.stringify(v))})`;
    return `z.literal(${lit(v)})`;
  }

  private typed(type: string, s: Obj, path: string, indent: string): string {
    switch (type) {
      case "string": {
        const format = typeof s.format === "string" ? s.format : undefined;
        let out = format && STRING_FORMATS[format] ? STRING_FORMATS[format] : "z.string()";
        if (format && !STRING_FORMATS[format]) this.skip(`format: ${format}`, path);
        if (typeof s.minLength === "number") out += `.min(${s.minLength})`;
        if (typeof s.maxLength === "number") out += `.max(${s.maxLength})`;
        if (typeof s.pattern === "string") out += `.regex(${regex(s.pattern)})`;
        for (const [kw, op] of Object.entries(FORMAT_LIMITS)) {
          if (typeof s[kw] === "string") out += `${br(indent)}.refine((v) => v ${op} ${lit(s[kw])})`;
        }
        return out;
      }
      case "integer":
      case "number": {
        let out = type === "integer" ? "z.int()" : "z.number()";
        if (typeof s.minimum === "number") out += `.gte(${s.minimum})`;
        if (typeof s.exclusiveMinimum === "number") out += `.gt(${s.exclusiveMinimum})`;
        if (typeof s.maximum === "number") out += `.lte(${s.maximum})`;
        if (typeof s.exclusiveMaximum === "number") out += `.lt(${s.exclusiveMaximum})`;
        if (typeof s.multipleOf === "number") out += `.multipleOf(${s.multipleOf})`;
        return out;
      }
      case "boolean":
        return "z.boolean()";
      case "null":
        return "z.null()";
      case "array":
        return this.array(s, path, indent);
      case "object":
        return this.object(s, path, indent);
      default:
        this.skip(`type: ${type}`, path);
        return "z.unknown()";
    }
  }

  private array(s: Obj, path: string, indent: string): string {
    // Tuples: prefixItems (2020-12) or an items array (draft-07).
    const prefix = Array.isArray(s.prefixItems) ? s.prefixItems : Array.isArray(s.items) ? s.items : null;
    let out: string;
    if (prefix) {
      const declared = Array.isArray(s.prefixItems) ? s.items : s.additionalItems;
      // Without a rule for the rest, unevaluatedItems: false closes the tuple as well.
      const rest = declared === undefined && s.unevaluatedItems === false ? false : declared;
      const items = prefix.map((p, i) => this.schema(p as Schema, `${path}/${i}`, indent)).join(", ");
      out =
        rest === false
          ? `z.tuple([${items}])`
          : `z.tuple([${items}], ${rest === undefined ? "z.unknown()" : this.schema(rest as Schema, `${path}/items`, indent)})`;
    } else {
      out = `z.array(${s.items === undefined ? "z.unknown()" : this.schema(s.items as Schema, `${path}/items`, indent)})`;
      if (typeof s.minItems === "number") out += `.min(${s.minItems})`;
      if (typeof s.maxItems === "number") out += `.max(${s.maxItems})`;
      if (s.unevaluatedItems !== undefined && s.items === undefined) this.skip("unevaluatedItems", path);
    }
    if (s.uniqueItems === true) {
      out += `${br(indent)}.refine((a) => new Set(a.map((v) => JSON.stringify(v))).size === a.length, { message: "Items must be unique" })`;
    }
    if (s.contains !== undefined) {
      const inner = this.schema(s.contains as Schema, `${path}/contains`, indent);
      const min = typeof s.minContains === "number" ? s.minContains : 1;
      const count = `a.filter((v) => ${inner}.safeParse(v).success).length`;
      out +=
        typeof s.maxContains === "number"
          ? `${br(indent)}.refine((a) => { const n = ${count}; return n >= ${min} && n <= ${s.maxContains}; })`
          : `${br(indent)}.refine((a) => ${count} >= ${min})`;
    }
    return out;
  }

  private object(s: Obj, path: string, indent: string): string {
    const props = { ...(isObj(s.properties) ? (s.properties as Record<string, Schema>) : {}) };
    const required = new Set(Array.isArray(s.required) ? (s.required as string[]) : []);
    for (const r of required) if (!(r in props)) props[r] = true;
    // unevaluatedProperties: false is additionalProperties: false when nothing else evaluates properties.
    const composed = ["allOf", "anyOf", "oneOf", "if", "$ref", "dependentSchemas", "patternProperties"].some(
      (k) => k in s,
    );
    const closed = s.additionalProperties === false || (s.unevaluatedProperties === false && !composed);
    if (s.unevaluatedProperties !== undefined && !(s.unevaluatedProperties === false && !composed)) {
      this.skip("unevaluatedProperties", path);
    }
    const extra = closed ? false : s.additionalProperties;
    const names = Object.keys(props);

    let out: string;
    if (names.length === 0 && isObj(extra)) {
      out = `z.record(z.string(), ${this.schema(extra, `${path}/additionalProperties`, indent)})`;
    } else {
      const inner = indent + "  ";
      const fields = names.map((k) => {
        const v = this.schema(props[k], `${path}/${k}`, inner);
        return `${inner}${key(k)}: ${v}${required.has(k) ? "" : ".optional()"},`;
      });
      const body = fields.length ? `{\n${fields.join("\n")}\n${indent}}` : "{}";
      out = extra === false ? `z.strictObject(${body})` : `z.object(${body})`;
      if (isObj(extra)) out += `.catchall(${this.schema(extra, `${path}/additionalProperties`, indent)})`;
    }
    if (typeof s.minProperties === "number")
      out += `${br(indent)}.refine((o) => Object.keys(o).length >= ${s.minProperties})`;
    if (typeof s.maxProperties === "number")
      out += `${br(indent)}.refine((o) => Object.keys(o).length <= ${s.maxProperties})`;
    if (s.propertyNames !== undefined) {
      const names = isObj(s.propertyNames) ? { type: "string", ...s.propertyNames } : s.propertyNames;
      const inner = this.schema(names as Schema, `${path}/propertyNames`, indent);
      out += `${br(indent)}.refine((o) => Object.keys(o).every((k) => ${inner}.safeParse(k).success))`;
    }
    // dependentRequired (2019-09+) and the array form of draft-07 dependencies.
    const dependencies = {
      ...(isObj(s.dependencies) ? s.dependencies : {}),
      ...(isObj(s.dependentRequired) ? s.dependentRequired : {}),
    };
    for (const [prop, deps] of Object.entries(dependencies)) {
      if (!Array.isArray(deps)) {
        this.skip("dependencies", `${path}/${prop}`);
        continue;
      }
      out += `${br(indent)}.refine((o) => !(${lit(prop)} in o) || [${deps.map(lit).join(", ")}].every((k) => k in o), { message: ${lit(`${prop} requires ${deps.join(", ")}`)} })`;
    }
    return out;
  }
}

/** Zod 4 code for a JSON Schema: one exported schema per definition plus the root, with its inferred type. */
export function schemaToZod(text: string): ExportResult {
  const parsed = parseSchema(text);
  if (!parsed.ok) return parsed;
  const { schema } = parsed;
  const defs = definitions(schema);
  const rootName = toTypeName(typeof schema.title === "string" ? schema.title : "Root");
  const names = new Map(Object.keys(defs).map((n) => [n, `${toTypeName(n)}Schema`]));
  const writer = new ZodWriter(names);

  const blocks = Object.entries(defs).map(([n, def]) => {
    const type = toTypeName(n);
    return `export const ${type}Schema = ${writer.schema(def, `/$defs/${n}`, "")};\nexport type ${type} = z.infer<typeof ${type}Schema>;`;
  });
  blocks.push(
    `export const ${rootName}Schema = ${writer.schema(schema, "", "")};\nexport type ${rootName} = z.infer<typeof ${rootName}Schema>;`,
  );

  const skipped = [...writer.skipped];
  const header = skipped.length ? `// Not converted (no Zod equivalent): ${skipped.join(", ")}\n` : "";
  return { ok: true, code: `${header}import { z } from "zod";\n\n${blocks.join("\n\n")}\n`, skipped };
}

// ── OpenAPI ──────────────────────────────────────────────────────────────────

export type OpenApiVersion = "3.1" | "3.0";

/** Keywords OpenAPI 3.0 does not have: they are dropped and reported. */
const NOT_IN_30 = new Set([
  "$schema",
  "$id",
  "$comment",
  "prefixItems",
  "if",
  "then",
  "else",
  "dependentRequired",
  "dependentSchemas",
  "dependencies",
  "unevaluatedProperties",
  "unevaluatedItems",
  "contains",
  "minContains",
  "maxContains",
  "propertyNames",
  "patternProperties",
  "additionalItems",
  "contentMediaType",
  "contentEncoding",
  "$anchor",
]);

/** Keywords whose value is a subschema (or a list of them), where 3.0 does not accept true/false. */
const SUBSCHEMA = new Set(["items", "not", "allOf", "anyOf", "oneOf"]);

/** OpenAPI 3.0 has no boolean schemas: true is {} and false is a schema nothing matches. */
const schema30 = (v: unknown) => (v === true ? {} : v === false ? { not: {} } : v);

function toOpenApi(value: unknown, version: OpenApiVersion, path: string, skipped: Set<string>): unknown {
  if (Array.isArray(value)) return value.map((v, i) => toOpenApi(v, version, `${path}/${i}`, skipped));
  if (!isObj(value)) return value;
  const out: Obj = {};
  for (const [k, raw] of Object.entries(value)) {
    let v = raw;
    if (version === "3.0") {
      // Without prefixItems, "items" would apply to every element: drop it with the tuple.
      if (k === "items" && "prefixItems" in value) {
        skipped.add(`items (${path || "/"})`);
        continue;
      }
      // ajv-formats keywords are not part of OpenAPI 3.0, which rejects unknown keywords.
      if (k.startsWith("format") && k !== "format") {
        skipped.add(`${k} (${path || "/"})`);
        continue;
      }
      if (SUBSCHEMA.has(k)) v = Array.isArray(v) ? v.map(schema30) : schema30(v);
      if (k === "properties" && isObj(v)) v = Object.fromEntries(Object.entries(v).map(([p, s]) => [p, schema30(s)]));
    }
    if (k === "$defs" || k === "definitions" || (k === "$schema" && version === "3.1")) continue;
    if (k === "$ref" && typeof v === "string") {
      const name = refName(v);
      out.$ref = name ? `#/components/schemas/${toTypeName(name)}` : v;
      continue;
    }
    if (version === "3.0") {
      if (NOT_IN_30.has(k)) {
        if (k !== "$schema") skipped.add(`${k} (${path || "/"})`);
        continue;
      }
      if (k === "type" && Array.isArray(v)) {
        const types = v.filter((t) => t !== "null");
        if (types.length < v.length) out.nullable = true;
        if (types.length === 1) out.type = types[0];
        else out.anyOf = types.map((t) => ({ type: t }));
        continue;
      }
      if (k === "const") {
        out.enum = [v];
        continue;
      }
      if (k === "examples" && Array.isArray(v)) {
        if (v.length) out.example = v[0];
        continue;
      }
      if ((k === "exclusiveMinimum" || k === "exclusiveMaximum") && typeof v === "number") {
        out[k === "exclusiveMinimum" ? "minimum" : "maximum"] = v;
        out[k] = true;
        continue;
      }
      if (k === "items" && Array.isArray(v)) {
        skipped.add(`items (${path || "/"})`);
        continue;
      }
    }
    // Property names are data, not keywords: keep them as they are.
    out[k] =
      k === "properties" && isObj(v)
        ? Object.fromEntries(Object.entries(v).map(([p, s]) => [p, toOpenApi(s, version, `${path}/${p}`, skipped)]))
        : toOpenApi(v, version, path ? `${path}/${k}` : `/${k}`, skipped);
  }
  return out;
}

/** An OpenAPI document (YAML) with the schema and its definitions under components/schemas. */
export function schemaToOpenApi(text: string, version: OpenApiVersion): ExportResult {
  const parsed = parseSchema(text);
  if (!parsed.ok) return parsed;
  const { schema } = parsed;
  const skipped = new Set<string>();
  const rootName = toTypeName(typeof schema.title === "string" ? schema.title : "Root");
  const schemas: Obj = {};
  for (const [n, def] of Object.entries(definitions(schema)))
    schemas[toTypeName(n)] = toOpenApi(def, version, `/$defs/${n}`, skipped);
  schemas[rootName] = toOpenApi(schema, version, "", skipped);

  const doc = {
    openapi: version === "3.1" ? "3.1.0" : "3.0.3",
    info: { title: typeof schema.title === "string" ? schema.title : "API", version: "1.0.0" },
    paths: {},
    components: { schemas },
  };
  const list = [...skipped];
  const header = list.length ? `# Not supported in OpenAPI 3.0 (removed): ${list.join(", ")}\n` : "";
  return { ok: true, code: header + stringify(doc, { lineWidth: 0 }), skipped: list };
}
