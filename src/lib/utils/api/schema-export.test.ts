import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { schemaToOpenApi, schemaToZod } from "./schema-export";

const code = (r: ReturnType<typeof schemaToZod>) => (r.ok ? r.code : `error: ${r.error}`);

describe("schemaToZod", () => {
  it("maps types, formats, limits and required properties", () => {
    const out = code(
      schemaToZod(
        JSON.stringify({
          title: "user account",
          type: "object",
          required: ["id", "email"],
          additionalProperties: false,
          properties: {
            id: { type: "integer", minimum: 1 },
            email: { type: "string", format: "email" },
            name: { type: "string", minLength: 2, maxLength: 20, pattern: "^[A-Z]" },
            role: { enum: ["admin", "viewer"] },
            phone: { type: ["string", "null"] },
            score: { type: "number", exclusiveMaximum: 100, multipleOf: 0.5 },
            "first-name": { const: "Ada" },
          },
        }),
      ),
    );
    expect(out).toContain('import { z } from "zod";');
    expect(out).toContain("export const UserAccountSchema = z.strictObject({");
    expect(out).toContain("id: z.int().gte(1),");
    expect(out).toContain("email: z.email(),");
    expect(out).toContain("name: z.string().min(2).max(20).regex(/^[A-Z]/).optional(),");
    expect(out).toContain('role: z.enum(["admin", "viewer"]).optional(),');
    expect(out).toContain("phone: z.string().nullable().optional(),");
    expect(out).toContain("score: z.number().lt(100).multipleOf(0.5).optional(),");
    expect(out).toContain('"first-name": z.literal("Ada").optional(),');
    expect(out).toContain("export type UserAccount = z.infer<typeof UserAccountSchema>;");
  });

  it("exports $defs as their own schemas and references them lazily", () => {
    const out = code(
      schemaToZod(
        JSON.stringify({
          type: "object",
          properties: { home: { $ref: "#/$defs/address" } },
          $defs: { address: { type: "object", properties: { city: { type: "string" } } } },
        }),
      ),
    );
    expect(out).toContain("export const AddressSchema = z.object({");
    expect(out).toContain("home: z.lazy(() => AddressSchema).optional(),");
    expect(out.indexOf("AddressSchema =")).toBeLessThan(out.indexOf("RootSchema ="));
  });

  it("converts tuples, unions, records and refinements", () => {
    const out = code(
      schemaToZod(
        JSON.stringify({
          type: "object",
          properties: {
            point: { type: "array", prefixItems: [{ type: "number" }, { type: "number" }], items: false },
            open: { type: "array", items: [{ type: "string" }] },
            id: { anyOf: [{ type: "string" }, { type: "integer" }] },
            labels: { type: "object", additionalProperties: { type: "string" } },
            tags: { type: "array", items: { type: "string" }, uniqueItems: true },
            day: { type: "string", format: "date", formatMinimum: "2026-01-01" },
            nope: false,
          },
          dependentRequired: { phone: ["countryCode"] },
        }),
      ),
    );
    expect(out).toContain("point: z.tuple([z.number(), z.number()]).optional(),");
    expect(out).toContain("open: z.tuple([z.string()], z.unknown()).optional(),");
    expect(out).toContain("id: z.union([z.string(), z.int()]).optional(),");
    expect(out).toContain("labels: z.record(z.string(), z.string()).optional(),");
    expect(out).toContain(".refine((a) => new Set(a.map((v) => JSON.stringify(v))).size === a.length");
    expect(out).toContain('.refine((v) => v >= "2026-01-01")');
    expect(out).toContain("nope: z.never().optional(),");
    expect(out).toContain('.refine((o) => !("phone" in o) || ["countryCode"].every((k) => k in o)');
  });

  it("lists the keywords it cannot convert instead of dropping them silently", () => {
    const r = schemaToZod(
      JSON.stringify({
        type: "object",
        properties: { method: { type: "string" } },
        if: { properties: { method: { const: "delivery" } } },
        then: { required: ["address"] },
      }),
    );
    expect(r.ok && r.skipped).toEqual(["if (/)", "then (/)"]);
    expect(code(r)).toMatch(/^\/\/ Not converted \(no Zod equivalent\): if \(\/\), then \(\/\)\n/);
  });

  it("rejects text that is not a JSON object", () => {
    expect(schemaToZod("{ nope")).toEqual({ ok: false, error: "invalid-json" });
    expect(schemaToZod("[1, 2]")).toEqual({ ok: false, error: "not-schema" });
  });
});

describe("schemaToOpenApi", () => {
  const schema = JSON.stringify({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "Order",
    type: "object",
    properties: {
      status: { const: "paid" },
      note: { type: ["string", "null"] },
      total: { type: "number", exclusiveMinimum: 0 },
      point: { type: "array", prefixItems: [{ type: "number" }], items: false },
      legacy: false,
      day: { type: "string", format: "date", formatMinimum: "2026-01-01" },
      shipping: { $ref: "#/$defs/shipping" },
    },
    $defs: { shipping: { type: "object", properties: { method: { type: "string" } } } },
  });
  interface OpenApiDoc {
    openapi: string;
    paths: unknown;
    components: {
      schemas: Record<string, { $schema?: unknown; $defs?: unknown; properties: Record<string, unknown> }>;
    };
  }
  const doc = (version: "3.1" | "3.0") => {
    const r = schemaToOpenApi(schema, version);
    if (!r.ok) throw new Error(r.error);
    return { doc: parse(r.code) as OpenApiDoc, r };
  };

  it("3.1 keeps JSON Schema and moves definitions to components", () => {
    const { doc: d, r } = doc("3.1");
    expect(d.openapi).toBe("3.1.0");
    expect(d.paths).toEqual({});
    expect(Object.keys(d.components.schemas)).toEqual(["Shipping", "Order"]);
    const order = d.components.schemas.Order;
    expect(order.$schema).toBeUndefined();
    expect(order.$defs).toBeUndefined();
    expect(order.properties.shipping).toEqual({ $ref: "#/components/schemas/Shipping" });
    expect(order.properties.note).toEqual({ type: ["string", "null"] });
    expect(r.skipped).toEqual([]);
  });

  it("3.0 rewrites what that dialect lacks and reports what it cannot keep", () => {
    const { doc: d, r } = doc("3.0");
    const p = d.components.schemas.Order.properties;
    expect(d.openapi).toBe("3.0.3");
    expect(p.status).toEqual({ enum: ["paid"] });
    expect(p.note).toEqual({ nullable: true, type: "string" });
    expect(p.total).toEqual({ type: "number", minimum: 0, exclusiveMinimum: true });
    expect(p.point).toEqual({ type: "array" });
    expect(p.legacy).toEqual({ not: {} });
    expect(p.day).toEqual({ type: "string", format: "date" });
    expect(r.skipped).toEqual(["prefixItems (/point)", "items (/point)", "formatMinimum (/day)"]);
    expect(r.ok && r.code.startsWith("# Not supported in OpenAPI 3.0 (removed):")).toBe(true);
  });
});

describe("schemaToZod: less common keywords", () => {
  const zod = (schema: unknown) => {
    const r = schemaToZod(JSON.stringify(schema));
    if (!r.ok) throw new Error(r.error);
    return r;
  };

  it("composes allOf, not, nullable and descriptions", () => {
    const { code: out } = zod({
      type: "object",
      required: ["a"],
      properties: {
        a: { type: "string", allOf: [{ minLength: 1 }], not: { const: "x" }, nullable: true, description: "A" },
        any: true,
        none: false,
      },
    });
    expect(out).toContain("a: z.intersection(z.string(), z.string().min(1))");
    expect(out).toContain('.refine((v) => !z.literal("x").safeParse(v).success).nullable().describe("A"),');
    expect(out).toContain("any: z.unknown().optional(),");
    expect(out).toContain("none: z.never().optional(),");
  });

  it("writes enums, unions and literals of every kind", () => {
    const { code: out } = zod({
      properties: {
        one: { enum: [1] },
        mixed: { enum: [1, "a", null] },
        obj: { const: { a: 1 } },
        single: { anyOf: [{ type: "string" }] },
        choice: { oneOf: [{ type: "boolean" }, { type: "null" }] },
        onlyNull: { type: ["null"] },
        many: { type: ["string", "number"] },
        empty: {},
      },
    });
    expect(out).toContain("one: z.literal(1).optional(),");
    expect(out).toContain('mixed: z.union([z.literal(1), z.literal("a"), z.null()]).optional(),');
    expect(out).toContain('obj: z.unknown().refine((v) => JSON.stringify(v) === "{\\"a\\":1}").optional(),');
    expect(out).toContain("single: z.string().optional(),");
    expect(out).toContain("choice: z.union([z.boolean(), z.null()]).optional(),");
    expect(out).toContain("onlyNull: z.null().optional(),");
    expect(out).toContain("many: z.union([z.string(), z.number()]).optional(),");
    expect(out).toContain("empty: z.unknown().optional(),");
  });

  it("guesses the type from the keywords", () => {
    const { code: out } = zod({
      properties: {
        o: { required: ["x"] },
        arr: { items: { type: "string" }, minItems: 1, maxItems: 3 },
        s: { format: "uuid" },
        n: { minimum: 0, exclusiveMinimum: 0, maximum: 9 },
        unknownFormat: { type: "string", format: "hostname" },
        weird: { type: "file" },
      },
    });
    expect(out).toContain("x: z.unknown(),");
    expect(out).toContain("arr: z.array(z.string()).min(1).max(3).optional(),");
    expect(out).toContain("s: z.uuid().optional(),");
    expect(out).toContain("n: z.number().gte(0).gt(0).lte(9).optional(),");
    expect(out).toContain("unknownFormat: z.string().optional(),");
    expect(out).toContain(
      "// Not converted (no Zod equivalent): format: hostname (/unknownFormat), type: file (/weird)",
    );
  });

  it("converts arrays: tuples, contains and unevaluated items", () => {
    const { code: out, skipped } = zod({
      properties: {
        open: { prefixItems: [{ type: "string" }] },
        closed: { prefixItems: [{ type: "string" }], unevaluatedItems: false },
        rest: { items: [{ type: "string" }], additionalItems: { type: "number" } },
        some: { type: "array", contains: { type: "number" } },
        range: { type: "array", contains: { type: "number" }, minContains: 2, maxContains: 3 },
        loose: { type: "array", unevaluatedItems: false },
      },
    });
    expect(out).toContain("open: z.tuple([z.string()], z.unknown()).optional(),");
    expect(out).toContain("closed: z.tuple([z.string()]).optional(),");
    expect(out).toContain("rest: z.tuple([z.string()], z.number()).optional(),");
    expect(out).toContain(".refine((a) => a.filter((v) => z.number().safeParse(v).success).length >= 1)");
    expect(out).toContain(
      "const n = a.filter((v) => z.number().safeParse(v).success).length; return n >= 2 && n <= 3;",
    );
    expect(skipped).toContain("unevaluatedItems (/loose)");
  });

  it("converts object limits, property names, dependencies and records", () => {
    const { code: out, skipped } = zod({
      type: "object",
      additionalProperties: { type: "number" },
      minProperties: 1,
      maxProperties: 5,
      propertyNames: { pattern: "^[a-z]+$" },
      dependencies: { a: ["b"], c: { required: ["d"] } },
      properties: {
        dict: { type: "object", additionalProperties: { type: "string" } },
        names: { type: "object", propertyNames: false },
        composed: { type: "object", allOf: [{}], unevaluatedProperties: false },
        closedByUnevaluated: { type: "object", unevaluatedProperties: false },
      },
    });
    expect(out).toContain(".catchall(z.number())");
    expect(out).toContain(".refine((o) => Object.keys(o).length >= 1)");
    expect(out).toContain(".refine((o) => Object.keys(o).length <= 5)");
    expect(out).toContain(
      ".refine((o) => Object.keys(o).every((k) => z.string().regex(/^[a-z]+$/).safeParse(k).success))",
    );
    expect(out).toContain(".refine((o) => Object.keys(o).every((k) => z.never().safeParse(k).success))");
    expect(out).toContain('.refine((o) => !("a" in o) || ["b"].every((k) => k in o), { message: "a requires b" })');
    expect(out).toContain("dict: z.record(z.string(), z.string()).optional(),");
    expect(out).toContain("closedByUnevaluated: z.strictObject({}).optional(),");
    expect(skipped).toEqual(expect.arrayContaining(["dependencies (/c)", "unevaluatedProperties (/composed)"]));
  });

  it("reads draft-07 definitions and reports unknown references", () => {
    const { code: out, skipped } = zod({
      definitions: { item: { type: "string" } },
      properties: { a: { $ref: "#/definitions/item" }, b: { $ref: "other.json" } },
    });
    expect(out).toContain("export const ItemSchema = z.string();");
    expect(out).toContain("a: z.lazy(() => ItemSchema).optional(),");
    expect(skipped).toContain("$ref (/b)");
  });

  it("rejects text that is not a schema object", () => {
    expect(schemaToZod("{oops")).toEqual({ ok: false, error: "invalid-json" });
    expect(schemaToZod("[1]")).toEqual({ ok: false, error: "not-schema" });
  });
});

describe("schemaToOpenApi: 3.0 conversions", () => {
  const openapi = (schema: unknown, version: "3.0" | "3.1" = "3.0") => {
    const r = schemaToOpenApi(JSON.stringify(schema), version);
    if (!r.ok) throw new Error(r.error);
    return { doc: parse(r.code), skipped: r.skipped };
  };

  it("rewrites keywords OpenAPI 3.0 lacks", () => {
    const { doc, skipped } = openapi({
      properties: {
        multi: { type: ["string", "number", "null"] },
        examples: { type: "string", examples: ["a", "b"] },
        noExamples: { type: "string", examples: [] },
        max: { type: "number", exclusiveMaximum: 10 },
        min: { type: "number", exclusiveMinimum: 1 },
        tuple: { items: [{ type: "string" }] },
        prefixed: { prefixItems: [{ type: "string" }], items: false },
        when: { type: "string", formatMinimum: "2020-01-01" },
        anything: true,
        nothing: false,
        list: { anyOf: [true, false] },
        ref: { $ref: "external.json" },
      },
    });
    const p = doc.components.schemas.Root.properties;
    expect(p.multi).toEqual({ nullable: true, anyOf: [{ type: "string" }, { type: "number" }] });
    expect(p.examples).toEqual({ type: "string", example: "a" });
    expect(p.noExamples).toEqual({ type: "string" });
    expect(p.max).toEqual({ type: "number", maximum: 10, exclusiveMaximum: true });
    expect(p.min).toEqual({ type: "number", minimum: 1, exclusiveMinimum: true });
    expect(p.tuple).toEqual({});
    expect(p.anything).toEqual({});
    expect(p.nothing).toEqual({ not: {} });
    expect(p.list).toEqual({ anyOf: [{}, { not: {} }] });
    expect(p.ref).toEqual({ $ref: "external.json" });
    expect(skipped).toEqual(
      expect.arrayContaining([
        "items (/tuple)",
        "items (/prefixed)",
        "prefixItems (/prefixed)",
        "formatMinimum (/when)",
      ]),
    );
    expect(doc.info.title).toBe("API");
  });

  it("keeps 3.1 schemas as they are", () => {
    const { doc } = openapi({ title: "Pet", type: ["string", "null"], $schema: "x" }, "3.1");
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.components.schemas.Pet).toEqual({ title: "Pet", type: ["string", "null"] });
    expect(schemaToOpenApi("1", "3.1")).toEqual({ ok: false, error: "not-schema" });
  });
});
