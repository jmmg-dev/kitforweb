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
