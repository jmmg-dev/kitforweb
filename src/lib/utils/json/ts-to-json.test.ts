import { describe, expect, it } from "vitest";
import { looksLikeTypeScript, parseTypeScript, pickRoot, tsToJson } from "./ts-to-json";

const json = (source: string, options?: Parameters<typeof tsToJson>[1]) => {
  const r = tsToJson(source, options);
  if (!r.ok) throw new Error(`${r.error} (${r.line}:${r.column})`);
  return { value: JSON.parse(r.output), warnings: r.warnings ?? [] };
};

describe("TypeScript → JSON", () => {
  it("builds an object from an interface, with realistic values by property name", () => {
    const { value } = json(`
      export interface User {
        id: number;
        name: string;
        email?: string;
        active: boolean;
        createdAt: Date;
        website: string | null;
      }`);
    expect(value).toEqual({
      id: 1,
      name: "Ada Lovelace",
      email: "ada@example.com",
      active: true,
      createdAt: "2024-05-01T10:00:00.000Z",
      website: "https://example.com",
    });
  });

  it("tells prices from totals", () => {
    expect(json("type T = { totalPrice: number; total: number }").value).toEqual({ totalPrice: 19.99, total: 3 });
  });

  it("can leave optional properties out", () => {
    expect(json("interface A { id: number; note?: string }", { includeOptional: false }).value).toEqual({ id: 1 });
  });

  it("resolves references, arrays and literal unions (the first member wins)", () => {
    const { value } = json(`
      interface User { roles: ("admin" | "editor")[]; address: Address; tags: Array<string>; }
      interface Address { city: string; zip: string | null }`);
    expect(value).toEqual({ roles: ["admin"], address: { city: "London", zip: "SW1A 1AA" }, tags: ["text"] });
  });

  it("uses the singular of an array name to guess its items", () => {
    expect(json("type T = { emails: string[]; categories: { name: string }[] }").value).toEqual({
      emails: ["ada@example.com"],
      categories: [{ name: "Ada Lovelace" }],
    });
  });

  it("merges extends and intersections, and supports type aliases, tuples and enums", () => {
    const { value } = json(`
      enum Status { Active = "active", Disabled = "disabled" }
      interface Base { id: number }
      interface Post extends Base { status: Status; point: [number, number] }
      type WithAuthor = Post & { author: string };`);
    expect(value).toEqual({ id: 1, status: "active", point: [42, 42], author: "Ada Lovelace" });
  });

  it("handles Record, Partial, Pick, Omit and index signatures", () => {
    const { value } = json(`
      interface User { id: number; name: string; password: string }
      type Root = {
        byLang: Record<"en" | "es", string>;
        meta: { [key: string]: number };
        public: Omit<User, "password">;
        idOnly: Pick<User, "id">;
        draft: Partial<User>;
      }`);
    expect(value).toEqual({
      byLang: { en: "text", es: "text" },
      meta: { key: 42 },
      public: { id: 1, name: "Ada Lovelace" },
      idOnly: { id: 1 },
      draft: { id: 1, name: "Ada Lovelace", password: "s3cr3t-P4ssw0rd" },
    });
  });

  it("substitutes generic parameters", () => {
    const { value } = json(`
      interface Page<T> { items: T[]; total: number }
      interface User { email: string }
      type Root = Page<User>;`);
    expect(value).toEqual({ items: [{ email: "ada@example.com" }], total: 3 });
  });

  it("skips methods and function properties, and stops recursive types", () => {
    const { value } = json(`
      interface Node { name: string; children: Node[]; onClick: () => void; render(): string }`);
    expect(value).toEqual({ name: "Ada Lovelace", children: [null] });
  });

  it("ignores comments, imports, modifiers and readonly", () => {
    const { value } = json(`
      import type { X } from "./x";
      /** A user. */
      export declare interface User {
        // the id
        readonly id: number;
        readonly tags: readonly string[];
      }`);
    expect(value).toEqual({ id: 1, tags: ["text"] });
  });

  it("warns about types it does not know and leaves them null", () => {
    const { value, warnings } = json("interface A { owner: Person }");
    expect(value).toEqual({ owner: null });
    expect(warnings).toEqual(['Unknown type "Person": left as null.']);
  });

  it("reports syntax errors with their position", () => {
    expect(tsToJson("interface A {\n  id number;\n}")).toMatchObject({ ok: false, line: 2, column: 6 });
    expect(tsToJson("const a = 1;")).toMatchObject({ ok: false });
    expect(tsToJson("   ")).toMatchObject({ ok: false, error: "Empty input" });
  });
});

describe("root type", () => {
  const declarations = parseTypeScript("interface Address { city: string } interface User { address: Address }");

  it("prefers the requested name", () => {
    expect(pickRoot(declarations, "Address").name).toBe("Address");
  });

  it("otherwise takes the type that no other type uses", () => {
    expect(pickRoot(declarations).name).toBe("User");
    expect(pickRoot(declarations, "Missing").name).toBe("User");
  });
});

describe("looksLikeTypeScript", () => {
  it.each(["interface A {}", "export interface User {", "// types\ntype A = string", "export const enum E {}"])(
    "recognises %s",
    (text) => expect(looksLikeTypeScript(text)).toBe(true),
  );

  it.each(['{"a": 1}', "[1, 2]", "typeof x"])("ignores %s", (text) => expect(looksLikeTypeScript(text)).toBe(false));
});
