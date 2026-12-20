import { describe, expect, it } from "vitest";
import { IntlMessageFormat } from "intl-messageformat";
import { formatSql, minifySql, unclosedComment } from "../sql/format";
import { parseSchema, toMermaidEr, unquote } from "../sql/er";
import { formatXml, jsonToXml, minifyXml, validateXml, xmlToJson } from "../xml/xml";
import { generateSchema, inferSchema, validateJsonSchema } from "./json-schema";
import en from "@/i18n/messages/en.json";
import es from "@/i18n/messages/es.json";
import fr from "@/i18n/messages/fr.json";
import pt from "@/i18n/messages/pt.json";
// add-doc:off openapi-viewer start
// import { deref, parseOpenApi, resolveRef } from "./openapi";
// add-doc:off openapi-viewer end

const out = (r: { ok: boolean; output?: string }) => (r.ok ? (r as { output: string }).output : "");

describe("SQL formatter", () => {
  it("formats with upper-case keywords and one clause per line", () => {
    expect(
      out(
        formatSql("select id,name from users where active=true order by name", {
          dialect: "postgresql",
          keywordCase: "upper",
          indent: 2,
        }),
      ),
    ).toBe("SELECT\n  id,\n  name\nFROM\n  users\nWHERE\n  active = TRUE\nORDER BY\n  name");
  });

  it("supports dialects and indentation", () => {
    expect(
      out(formatSql("SELECT TOP 5 * FROM [dbo].[t]", { dialect: "tsql", keywordCase: "upper", indent: 4 })),
    ).toContain("    [dbo].[t]");
  });

  it("reports parse errors", () => {
    const r = formatSql("SELECT * FROM t WHERE 'unclosed", { dialect: "sql", keywordCase: "upper", indent: 2 });
    expect(r.ok).toBe(false);
  });

  it("finds a /* comment that is never closed, skipping quotes and -- comments", () => {
    expect(unclosedComment("SELECT 1 /* open")).toEqual({ offset: 9, line: 1, column: 10 });
    expect(unclosedComment("SELECT 1\nFROM t\n  /* open")).toEqual({ offset: 18, line: 3, column: 3 });
    expect(unclosedComment("SELECT 1 /* closed */ FROM t")).toBeNull();
    // Inside strings, quoted identifiers (with doubled quotes) and line comments, /* is text
    expect(unclosedComment('SELECT \'/* no\', "a""/*", `b/*` -- /* no\nFROM t')).toBeNull();
    expect(unclosedComment("SELECT 'it''s /* text'")).toBeNull();
    expect(unclosedComment("SELECT 'unclosed /* text")).toBeNull();
    expect(unclosedComment("SELECT a / b * c")).toBeNull();
  });

  it("minifies, keeping strings and dropping comments", () => {
    expect(minifySql("SELECT a , b -- comment\nFROM t /* x */\nWHERE c = 'two  spaces' AND d = 'it''s'")).toBe(
      "SELECT a, b FROM t WHERE c = 'two  spaces' AND d = 'it''s'",
    );
  });
});

describe("SQL → ER diagram", () => {
  const ddl = `
    CREATE TABLE public.users (
      id SERIAL PRIMARY KEY,
      email VARCHAR(255) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT now()
    );
    CREATE TABLE "orders" (
      id BIGINT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      total NUMERIC(10, 2),
      CONSTRAINT orders_pk PRIMARY KEY (id)
    );
    CREATE TABLE profiles (
      user_id INT PRIMARY KEY,
      bio TEXT,
      FOREIGN KEY (user_id) REFERENCES users (id)
    );
    CREATE TABLE \`order_items\` (
      order_id BIGINT NOT NULL,
      sku VARCHAR(20) NOT NULL,
      PRIMARY KEY (order_id, sku)
    );
    ALTER TABLE order_items ADD CONSTRAINT fk_order FOREIGN KEY (order_id) REFERENCES orders (id);
  `;

  it("unquotes identifiers and drops the schema", () => {
    expect(unquote('public."users"')).toBe("users");
    expect(unquote("[dbo].[Users]")).toBe("Users");
    expect(unquote("`items`")).toBe("items");
  });

  it("parses tables, columns, keys and relations", () => {
    const s = parseSchema(ddl);
    expect(s.tables.map((t) => t.name)).toEqual(["users", "orders", "profiles", "order_items"]);
    const users = s.tables[0];
    expect(users.columns).toEqual([
      { name: "id", type: "SERIAL", pk: true, fk: false, notNull: true, unique: false },
      { name: "email", type: "VARCHAR(255)", pk: false, fk: false, notNull: true, unique: true },
      { name: "created_at", type: "TIMESTAMP", pk: false, fk: false, notNull: false, unique: false },
    ]);
    expect(s.tables[1].columns.find((c) => c.name === "id")?.pk).toBe(true);
    expect(s.tables[1].columns.find((c) => c.name === "total")?.type).toBe("NUMERIC(10, 2)");
    expect(s.relations).toEqual([
      { from: "orders", fromColumns: ["user_id"], to: "users", toColumns: ["id"], oneToOne: false, optional: false },
      { from: "profiles", fromColumns: ["user_id"], to: "users", toColumns: ["id"], oneToOne: true, optional: false },
      {
        from: "order_items",
        fromColumns: ["order_id"],
        to: "orders",
        toColumns: ["id"],
        oneToOne: false,
        optional: false,
      },
    ]);
  });

  it("generates a Mermaid erDiagram", () => {
    const m = toMermaidEr(parseSchema(ddl));
    expect(m.split("\n")[0]).toBe("erDiagram");
    expect(m).toContain('users ||--o{ orders : "user_id"');
    expect(m).toContain('users ||--o| profiles : "user_id"');
    expect(m).toContain("VARCHAR(255) email UK");
    expect(m).toContain("NUMERIC(10,2) total");
    expect(m).toContain('TIMESTAMP created_at "nullable"');
  });

  it("draws an optional parent when the foreign key accepts NULL", () => {
    const m = toMermaidEr(parseSchema("CREATE TABLE a (id INT PRIMARY KEY, boss_id INT REFERENCES a(id));"));
    expect(m).toContain('a |o--o{ a : "boss_id"');
  });

  it("returns an empty schema when there is no CREATE TABLE", () => {
    expect(parseSchema("SELECT 1")).toEqual({ tables: [], relations: [] });
  });
});

describe("XML", () => {
  const xml =
    '<?xml version="1.0"?><order id="7"><item sku="A1">Pen</item><item sku="B2">Ink</item><!-- note --><qty>3</qty></order>';

  it("validates and locates errors", () => {
    expect(validateXml(xml)).toEqual({ ok: true });
    expect(validateXml("<a>\n  <b></a>")).toMatchObject({ ok: false, line: 2 });
  });

  it("converts XML to JSON keeping attributes", () => {
    const json = JSON.parse(out(xmlToJson(xml, { attributePrefix: "@_", parseValues: true })));
    expect(json.order["@_id"]).toBe(7);
    expect(json.order.item).toEqual([
      { "#text": "Pen", "@_sku": "A1" },
      { "#text": "Ink", "@_sku": "B2" },
    ]);
    expect(json.order.qty).toBe(3);
    const raw = JSON.parse(out(xmlToJson(xml, { attributePrefix: "$", parseValues: false })));
    expect(raw.order.$id).toBe("7");
  });

  it("converts JSON back to XML", () => {
    const x = out(
      jsonToXml('{"order":{"@_id":"7","item":[{"@_sku":"A1","#text":"Pen"}],"note":"a & b"}}', {
        attributePrefix: "@_",
      }),
    );
    expect(x).toContain('<order id="7">');
    expect(x).toContain('<item sku="A1">Pen</item>');
    expect(x).toContain("<note>a &amp; b</note>");
    expect(jsonToXml("[1]", { attributePrefix: "@_" }).ok).toBe(false);
    expect(jsonToXml('{"a":1,"b":2}', { attributePrefix: "@_" })).toMatchObject({
      ok: true,
      warnings: [{ code: "xmlSingleRoot" }],
    });
  });

  it("pretty-prints keeping comments and inline text", () => {
    expect(out(formatXml(xml))).toBe(
      '<?xml version="1.0"?>\n<order id="7">\n  <item sku="A1">Pen</item>\n  <item sku="B2">Ink</item>\n  <!-- note -->\n  <qty>3</qty>\n</order>\n',
    );
    expect(out(formatXml("<a><b/><c></c><d>\n  <e/>\n</d></a>", 4))).toBe(
      "<a>\n    <b/>\n    <c></c>\n    <d>\n        <e/>\n    </d>\n</a>\n",
    );
  });

  it("keeps text mixed with tags as written, on one line", () => {
    const p = "<p>Hello <b>big</b> <i>world</i>!</p>";
    expect(out(formatXml(`<doc>\n${p}\n</doc>`))).toBe(`<doc>\n  ${p}\n</doc>\n`);
    expect(out(minifyXml(`<doc>\n  ${p}\n</doc>`))).toBe(`<doc>${p}</doc>`);
    // A comment inside mixed content is dropped by minify, the text around it is not.
    expect(out(minifyXml("<p>a <!-- c --> b</p>"))).toBe("<p>a  b</p>");
  });

  it("keeps CDATA next to its tag, without adding spaces to its value", () => {
    expect(out(formatXml("<a><s>\n  <![CDATA[x < y]]>\n</s><t>1</t></a>"))).toBe(
      "<a>\n  <s><![CDATA[x < y]]></s>\n  <t>1</t>\n</a>\n",
    );
    expect(out(formatXml("<a>Note: <![CDATA[<b>]]></a>"))).toBe("<a>Note: <![CDATA[<b>]]></a>\n");
  });

  it("minifies", () => {
    expect(out(minifyXml("<a>\n  <b attr = 'x'>1</b>\n  <!-- c -->\n</a>"))).toBe("<a><b attr = 'x'>1</b></a>");
    expect(out(minifyXml("<a><!-- c --></a>", true))).toBe("<a><!-- c --></a>");
    expect(minifyXml("<a>").ok).toBe(false);
  });

  // Every English message of fast-xml-parser becomes a code of the "xmlErrors" messages, with its values.
  it.each([
    ["< a/>", "spaceAfterOpen", {}],
    ["<root>\n  <1item/>\n</root>", "invalidTagName", { name: "1item" }],
    ['<a b="1></a>', "attributeOpenQuote", { name: "a" }],
    ["<a></a x></a>", "closingTagAttributes", { name: "a" }],
    ["</a>", "closingTagNotOpened", { name: "a" }],
    ["<a>\n  <b></B>\n</a>", "closingTagMismatch", { expected: "b", found: "B", line: 2, column: 3, caseOnly: "yes" }],
    ["<a><b></a>", "closingTagMismatch", { expected: "b", found: "a", caseOnly: "no" }],
    ["<a>1</a>\n<b>2</b>", "multipleRoots", {}],
    ["<a>Smith & Sons</a>", "bareAmpersand", {}],
    ['{ "json": 1 }', "unexpectedChar", { char: "{" }],
    ["just text", "unexpectedChar", { char: "j" }],
    ["<a></a>text", "textAfterRoot", {}],
    ["", "noRootElement", {}],
    ["<root>\n  <!-- not closed\n</root>", "unclosedTag", { name: "root" }],
    ['\n<?xml version="1.0"?><a/>', "declarationNotFirst", {}],
    ['<a b="1"c="2"/>', "attributeNoSpace", { name: "c" }],
    ["<a id=7/>", "attributeWithoutValue", { name: "id" }],
    ['<a 1b="x"/>', "invalidAttributeName", { name: "1b" }],
    ['<a id="1" id="2"/>', "attributeRepeated", { name: "id" }],
  ])("translates %j as %s", (xml, code, params) => {
    const r = formatXml(xml);
    expect(r).toMatchObject({ ok: false, code, params: expect.objectContaining(params) });
    // The code exists in every language, and the message renders with its values.
    for (const messages of [en, es, fr, pt]) {
      const message = (messages.xmlErrors as Record<string, string>)[code];
      expect(message, code).toBeTypeOf("string");
      expect(String(new IntlMessageFormat(message, "en").format(r.ok ? {} : r.params))).not.toMatch(/\{\w+\}/);
    }
  });

  it("marks the XML error at its line and column", () => {
    const xml = "<root>\n  <name>Ada</Name>\n</root>";
    expect(formatXml(xml)).toMatchObject({ line: 2, column: 12, offset: xml.indexOf("</Name>") });
    expect(xmlToJson(xml, { attributePrefix: "@_", parseValues: false })).toMatchObject({ code: "closingTagMismatch" });
  });
});

describe("JSON Schema", () => {
  const schema = JSON.stringify({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    required: ["name", "email", "age"],
    properties: {
      name: { type: "string", minLength: 1 },
      email: { type: "string", format: "email" },
      age: { type: "integer", minimum: 18 },
      tags: { type: "array", items: { enum: ["a", "b"] } },
    },
    additionalProperties: false,
  });

  it("accepts valid data", () => {
    expect(validateJsonSchema(schema, '{"name":"Ada","email":"ada@example.com","age":36}')).toEqual({
      ok: true,
      valid: true,
    });
  });

  it("reports every error with a readable path and position", () => {
    const data =
      '{\n  "name": "Ada",\n  "email": "not-an-email",\n  "age": 12,\n  "tags": ["a", "z"],\n  "extra": 1\n}';
    const r = validateJsonSchema(schema, data);
    if (!r.ok || r.valid) throw new Error("expected errors");
    const byPath = Object.fromEntries(r.errors.map((e) => [e.path + ":" + e.keyword, e]));
    expect(byPath["email:format"]).toMatchObject({ message: "must be a valid email", line: 3 });
    expect(byPath["age:minimum"]).toMatchObject({ line: 4 });
    expect(byPath["tags[1]:enum"].message).toContain('"a", "b"');
    expect(byPath["(root):additionalProperties"].message).toContain("extra");
  });

  it("supports draft-07 schemas and reports missing properties", () => {
    const r = validateJsonSchema('{"type":"object","required":["id"]}', "{}");
    expect(r.ok && !r.valid && r.errors[0].message).toBe("missing required property “id”");
  });

  it("gives each error the params a translated message needs", () => {
    const schema = JSON.stringify({
      type: "object",
      required: ["id"],
      properties: {
        name: { type: "string", minLength: 3 },
        seats: { type: ["integer", "null"], maximum: 10 },
        plan: { enum: ["free", "pro"] },
      },
    });
    const r = validateJsonSchema(schema, '{"name":"Al","seats":"x","plan":"team"}');
    if (!r.ok || r.valid) throw new Error("expected errors");
    const params = Object.fromEntries(r.errors.map((e) => [e.keyword, e.params]));
    expect(params.required).toEqual({ missingProperty: "id" });
    expect(params.minLength).toEqual({ limit: 3 });
    expect(params.type).toEqual({ type: "integer,null" });
    expect(params.enum).toEqual({ values: '"free", "pro"' });
  });

  it("gives params for tuples, false schemas, format limits and contains ranges", () => {
    const schema = JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: {
        point: { prefixItems: [{ type: "number" }, { type: "number" }], items: false },
        legacy: false,
        since: { type: "string", format: "date", formatMinimum: "2024-01-01" },
        tags: { contains: { const: "x" }, minContains: 2, maxContains: 3 },
      },
    });
    const r = validateJsonSchema(schema, '{"point":[1,2,3],"legacy":1,"since":"2023-05-01","tags":["x"]}');
    if (!r.ok || r.valid) throw new Error("expected errors");
    const params = Object.fromEntries(r.errors.map((e) => [e.keyword, e.params]));
    expect(params.items).toEqual({ limit: 2 });
    expect(params["false schema"]).toEqual({});
    expect(params.formatMinimum).toEqual({ limit: "2024-01-01" });
    expect(params.contains).toEqual({ min: 2, max: 3 });
  });

  it("reports invalid schema or data", () => {
    expect(validateJsonSchema("{oops", "{}")).toMatchObject({ ok: false, error: "schema", line: 1 });
    expect(validateJsonSchema("{}", "[1,")).toMatchObject({ ok: false, error: "data" });
    expect(validateJsonSchema('{"type": "nope"}', "1")).toMatchObject({ ok: false, error: "schema" });
  });

  it("generates a schema from an example", () => {
    expect(
      inferSchema({ id: 1, email: "a@b.co", when: "2024-01-01T00:00:00Z", score: 1.5, tags: ["x"], extra: null }),
    ).toEqual({
      type: "object",
      properties: {
        id: { type: "integer" },
        email: { type: "string", format: "email" },
        when: { type: "string", format: "date-time" },
        score: { type: "number" },
        tags: { type: "array", items: { type: "string" } },
        extra: { type: "null" },
      },
      required: ["id", "email", "when", "score", "tags", "extra"],
      additionalProperties: false,
    });
    expect(inferSchema([1, "a"])).toEqual({ type: "array", items: { type: ["integer", "string"] } });
    const g = generateSchema('[{"a":1},{"a":2,"b":true}]');
    expect(g.ok && JSON.parse(g.schema).items.required).toEqual(["a"]);
  });

  it("a generated schema validates its own example", () => {
    const data = '{"user":{"id":"0190a5b8-6e1f-7c3a-9b2d-4e5f6a7b8c9d","site":"https://a.com"},"n":[1,2]}';
    const g = generateSchema(data);
    expect(g.ok && validateJsonSchema(g.schema, data)).toEqual({ ok: true, valid: true });
  });
});

// add-doc:off openapi-viewer start
// describe("OpenAPI", () => {
//   const spec = `
// openapi: 3.0.3
// info:
//   title: Shop API
//   version: "1.2.0"
// servers:
//   - url: https://api.shop.test/v1
// tags:
//   - name: orders
// paths:
//   /orders/{orderId}:
//     parameters:
//       - $ref: "#/components/parameters/OrderId"
//     get:
//       tags: [orders]
//       summary: Get an order
//       operationId: getOrder
//       responses:
//         "200":
//           description: The order
//           content:
//             application/json:
//               schema:
//                 $ref: "#/components/schemas/Order"
//         "404":
//           description: Not found
//   /orders:
//     post:
//       tags: [orders]
//       operationId: createOrder
//       requestBody:
//         required: true
//         content:
//           application/json:
//             schema:
//               $ref: "#/components/schemas/Order"
//       responses:
//         "201":
//           description: Created
//   /items/{id}:
//     get:
//       operationId: getOrder
//       responses: {}
// components:
//   parameters:
//     OrderId:
//       name: orderId
//       in: path
//       required: true
//       schema: { type: string, format: uuid }
//   schemas:
//     Order:
//       type: object
//       properties:
//         id: { type: string }
//         parent: { $ref: "#/components/schemas/Order" }
//         customer: { $ref: "#/components/schemas/Missing" }
// `;
//
//   it("builds a navigable model", () => {
//     const r = parseOpenApi(spec);
//     if (!r.ok) throw new Error(r.error);
//     const { doc } = r;
//     expect(doc).toMatchObject({
//       version: "openapi-3",
//       title: "Shop API",
//       apiVersion: "1.2.0",
//       servers: ["https://api.shop.test/v1"],
//       schemas: ["Order"],
//     });
//     const get = doc.operations.find((o) => o.operationId === "getOrder" && o.path === "/orders/{orderId}")!;
//     expect(get.parameters).toEqual([
//       { name: "orderId", in: "path", required: true, type: "string (uuid)", description: undefined },
//     ]);
//     expect(get.responses.map((x) => x.status)).toEqual(["200", "404"]);
//     expect((get.responses[0].schema as { properties: { id: unknown } }).properties.id).toEqual({ type: "string" });
//     const post = doc.operations.find((o) => o.method === "post")!;
//     expect(post.requestBody).toMatchObject({ required: true, contentTypes: ["application/json"] });
//   });
//
//   it("lists problems: undeclared path params, duplicates, empty responses, broken refs", () => {
//     const r = parseOpenApi(spec);
//     if (!r.ok) throw new Error();
//     const messages = r.doc.issues.map((i) => i.message);
//     expect(messages).toEqual(
//       expect.arrayContaining([
//         "Path parameter “id” is not declared.",
//         "Duplicate operationId “getOrder”.",
//         "Every operation needs at least one response.",
//         "Broken reference: #/components/schemas/Missing",
//       ]),
//     );
//   });
//
//   it("resolves refs and stops at cycles", () => {
//     const root = { components: { schemas: { A: { properties: { self: { $ref: "#/components/schemas/A" } } } } } };
//     expect(resolveRef(root, "#/components/schemas/A")).toBe(root.components.schemas.A);
//     expect(deref(root, { $ref: "#/components/schemas/A" })).toEqual({
//       properties: { self: { $ref: "#/components/schemas/A" } },
//     });
//   });
//
//   it("supports Swagger 2.0 and JSON input", () => {
//     const r = parseOpenApi(
//       JSON.stringify({
//         swagger: "2.0",
//         info: { title: "Old", version: "1" },
//         host: "api.test",
//         basePath: "/v1",
//         schemes: ["https"],
//         paths: { "/ping": { get: { responses: { 200: { description: "ok" } } } } },
//       }),
//     );
//     expect(r.ok && r.doc).toMatchObject({
//       version: "swagger-2",
//       servers: ["https://api.test/v1"],
//       operations: [expect.objectContaining({ path: "/ping" })],
//     });
//   });
//
//   it("rejects documents that are not OpenAPI", () => {
//     expect(parseOpenApi("name: hello").ok).toBe(false);
//     expect(parseOpenApi("openapi: [unclosed")).toMatchObject({ ok: false, line: 1 });
//   });
// });
// add-doc:off openapi-viewer end

describe("JSON Schema: messages for every keyword", () => {
  const params = (schema: unknown, data: unknown) => {
    const r = validateJsonSchema(JSON.stringify(schema), JSON.stringify(data));
    if (!r.ok || r.valid) throw new Error("expected errors");
    return r.errors.map((e) => [e.keyword, e.params, e.path]);
  };

  it("flattens Ajv parameters", () => {
    expect(
      params({ $schema: "https://json-schema.org/draft/2020-12/schema", unevaluatedProperties: false }, { x: 1 }),
    ).toEqual([["unevaluatedProperties", { property: "x" }, "(root)"]]);
    expect(params({ type: ["string", "null"] }, 1)[0][1]).toEqual({ type: "string,null" });
    expect(params({ const: 1 }, 2)[0][1]).toEqual({ value: "1" });
    expect(params({ multipleOf: 3 }, 4)[0][1]).toEqual({ limit: 3 });
    expect(params({ pattern: "^a" }, "b")[0][1]).toEqual({ pattern: "^a" });
    expect(params({ uniqueItems: true }, [1, 1])[0][1]).toEqual({ i: 1, j: 0 });
    expect(params({ dependencies: { a: ["b"] } }, { a: 1 })[0][1]).toEqual({ property: "a", missingProperty: "b" });
    expect(params({ if: { minimum: 1 }, then: { maximum: 2 } }, 3).at(-1)?.[1]).toEqual({ failingKeyword: "then" });
    expect(params({ contains: { type: "string" } }, [1]).find(([k]) => k === "contains")?.[1]).toEqual({ min: 1 });
    expect(
      params(
        { $schema: "https://json-schema.org/draft/2020-12/schema", contains: { type: "string" }, maxContains: 1 },
        ["a", "b"],
      ).find(([k]) => k === "contains")?.[1],
    ).toEqual({ min: 1, max: 1 });
    expect(params({ type: "string", format: "date", formatMinimum: "2024-01-01" }, "2020-01-01")[0][1]).toEqual({
      limit: "2024-01-01",
    });
    expect(params({ not: {} }, 1)[0][1]).toEqual({});
  });

  it("writes paths with array indexes and nested keys", () => {
    expect(
      params({ properties: { a: { items: { properties: { b: { type: "string" } } } } } }, { a: [{ b: 1 }] })[0][2],
    ).toBe("a[0].b");
  });

  it("explains errors without a translation", () => {
    const r = validateJsonSchema('{"not":{}}', "1");
    expect(r.ok && !r.valid && r.errors[0].message).toBe("must NOT be valid");
  });

  it("merges inferred schemas of mixed arrays", () => {
    expect(inferSchema([{ a: 1, b: "x" }, { a: 2 }])).toEqual({
      type: "array",
      items: { type: "object", properties: { a: { type: "integer" }, b: { type: "string" } }, required: ["a"] },
    });
    expect(inferSchema([{ a: 1 }, { b: 1 }]).items).toEqual({
      type: "object",
      properties: { a: { type: "integer" }, b: { type: "integer" } },
    });
    expect(inferSchema(["a@b.co", "x"])).toEqual({ type: "array", items: { type: "string" } });
    expect(inferSchema(["a@b.co", "c@d.co"])).toEqual({ type: "array", items: { type: "string", format: "email" } });
    expect(inferSchema([[1], [2]])).toEqual({ type: "array", items: { type: "array", items: { type: "integer" } } });
    expect(inferSchema([])).toEqual({ type: "array" });
    expect(inferSchema({})).toEqual({ type: "object", properties: {}, additionalProperties: false });
    expect(inferSchema(true)).toEqual({ type: "boolean" });
  });

  it("fails to generate from invalid JSON", () => {
    expect(generateSchema("{oops")).toMatchObject({ ok: false });
  });
});
