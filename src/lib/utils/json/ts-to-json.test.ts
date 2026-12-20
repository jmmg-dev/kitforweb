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
    expect(warnings).toMatchObject([{ text: 'Unknown type "Person": left as null.' }]);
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

describe("TypeScript → JSON: sample values", () => {
  it("guesses strings by property name", () => {
    const names = {
      uuid: "3f2b8c1e-6a4d-4e2b-9f1a-2c7d5e8b9a01",
      password: "s3cr3t-P4ssw0rd",
      token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl",
      timestamp: "2024-05-01T10:00:00.000Z",
      avatar: "https://example.com/avatar.png",
      firstName: "Ada",
      lastName: "Lovelace",
      username: "ada",
      phone: "+44 20 7946 0958",
      city: "London",
      countryCode: "GB",
      country: "United Kingdom",
      zip: "SW1A 1AA",
      street: "1 Example Street",
      company: "Example Ltd",
      title: "Hello world",
      bio: "Lorem ipsum dolor sit amet.",
      color: "#22d3ee",
      currency: "EUR",
      locale: "en",
      status: "active",
      role: "admin",
      slug: "hello-world",
      ip: "192.168.1.1",
      version: "1.0.0",
      sku: "abc123",
      other: "text",
    };
    const source = `interface A { ${Object.keys(names)
      .map((k) => `${k}: string;`)
      .join(" ")} }`;
    expect(json(source).value).toEqual(names);
  });

  it("guesses numbers by property name", () => {
    const names = {
      age: 36,
      year: 2024,
      lat: 51.5074,
      lng: -0.1278,
      rating: 4.5,
      percent: 50,
      port: 8080,
      size: 3,
      updatedAt: 1714557600,
      n: 42,
    };
    const source = `interface A { ${Object.keys(names)
      .map((k) => `${k}: number;`)
      .join(" ")} }`;
    expect(json(source).value).toEqual(names);
  });

  it("samples every keyword", () => {
    expect(
      json(
        "interface A { a: bigint; b: null; c: object; d: undefined; e: void; f: never; g: symbol; h: any; i: unknown }",
      ).value,
    ).toEqual({ a: 1, b: null, c: {}, h: null, i: null });
  });

  it("samples built-in generic types", () => {
    const { value, warnings } = json(`
      type Keys = "x" | "y";
      interface Base { id: number; name: string; extra: boolean }
      interface A {
        list: Array<string>;
        empty: Array;
        set: Set<number>;
        dict: Record<Keys, number>;
        anyDict: Record<string, string>;
        bare: Record;
        fns: Record<"a", () => void>;
        map: Map<string, number>;
        part: Partial<Base>;
        nothing: Partial;
        picked: Pick<Base, "id" | "name">;
        omitted: Omit<Base, "extra">;
        noKeys: Pick<Base>;
        when: Date;
        s: String;
        count: Number;
        b: Boolean;
        o: Object;
        missing: Ghost;
      }`);
    expect(value).toEqual({
      list: ["text"],
      empty: [],
      set: [42],
      dict: { x: 42, y: 42 },
      anyDict: { key: "abc123" },
      bare: { key: null },
      fns: {},
      map: {},
      part: { id: 1, name: "Ada Lovelace", extra: true },
      nothing: null,
      picked: { id: 1, name: "Ada Lovelace" },
      omitted: { id: 1, name: "Ada Lovelace" },
      noKeys: { id: 1, name: "Ada Lovelace", extra: true },
      when: "2024-05-01T10:00:00.000Z",
      s: "text",
      count: 3,
      b: true,
      o: {},
      missing: null,
    });
    expect(warnings).toMatchObject([{ text: 'Unknown type "Ghost": left as null.' }]);
  });

  it("resolves literal keys through generics and aliases", () => {
    const { value } = json(`
      type K = "a" | "b";
      type R<T> = Record<T, number>;
      interface A { r: R<K>; viaAlias: Record<K, string> }`);
    expect(value).toEqual({ r: { a: 42, b: 42 }, viaAlias: { a: "text", b: "text" } });
  });

  it("drops functions and never from arrays, tuples and objects", () => {
    expect(json("interface A { fns: (() => void)[]; t: [string, never, number]; u: null | undefined }").value).toEqual({
      fns: [],
      t: ["text", 42],
      u: null,
    });
  });

  it("singularises collection names", () => {
    expect(
      json("interface A { categories: string[]; addresses: string[]; emails: string[]; boss: string[] }").value,
    ).toEqual({
      categories: ["text"],
      addresses: ["1 Example Street"],
      emails: ["ada@example.com"],
      boss: ["text"],
    });
  });

  it("returns null for a root that is only a function", () => {
    expect(json("type F = () => void").value).toBeNull();
  });
});

describe("TypeScript → JSON: syntax", () => {
  it("reads the less common type syntax", () => {
    const { value } = json(`
      import { X } from "x";
      export { Y };
      declare const enum E { "A" = -1, B }
      export default interface Root<T extends object = {}, U = string> {
        keyed: keyof Root;
        typed: typeof value;
        ro: readonly string[];
        u: unique symbol;
        ctor: new () => Root;
        inferred: T extends Array<infer I> ? I : never;
        indexed: Root["keyed"];
        dotted: NS.Inner;
        neg: -1;
        flag: false;
        tuple: [name: string, age?: number, ...rest: boolean[]];
        fn: (a: string, b?: number) => void;
        group: (string | number);
        spread: (...args: any[]) => void;
        noArgs: () => void;
        nested: ((x: number) => void);
        mapped: { readonly [K in "a" | "b" as Uppercase<K>]-?: number };
        signature: { [key: string]: number; readonly x: string };
        method(): void;
        generic<Q>(q: Q): Q;
        "quoted": string, 1: number;
        e: E;
      }`);
    expect(value).toMatchObject({
      keyed: "abc123",
      typed: "text",
      ro: ["text"],
      inferred: null,
      indexed: null,
      neg: -1,
      flag: false,
      tuple: ["text", 42, true],
      group: "text",
      mapped: {},
      signature: { x: "text" },
      quoted: "text",
      "1": 42,
      e: -1,
    });
    expect(value).not.toHaveProperty("fn");
    expect(value).not.toHaveProperty("ctor");
  });

  it("uses the first enum value, numbers by default", () => {
    expect(json("enum E { A, B } interface X { e: E }", { rootName: "X" }).value).toEqual({ e: 0 });
    expect(json("enum E { A = 'a' }").value).toBe("a");
    expect(json("enum E {}").value).toBe(0);
  });

  it("reports syntax errors with their position", () => {
    const err = (source: string) => {
      const r = tsToJson(source);
      return r.ok ? null : r.error;
    };
    expect(err("interface A { a: string /* open")).toMatch(/Unclosed comment/);
    expect(err('type A = "open')).toMatch(/Unclosed string/);
    expect(err("type A = #")).toMatch(/Unexpected character/);
    expect(err("interface 1 {}")).toMatch(/Expected a name but found "1"/);
    expect(err("enum E { 1 }")).toMatch(/Expected an enum member/);
    expect(err("type A = -x")).toMatch(/Expected a number/);
    expect(err("type A = ;")).toMatch(/Expected a type/);
    expect(err("type A = (a: string")).toMatch(/Expected "\)" but found end of input/);
    expect(err("interface A { m(a: string ")).toMatch(/Expected "\)"/);
    expect(err("interface A { [: string }")).toMatch(/Expected a name/);
    expect(err("interface A { (: string }")).toMatch(/Expected a property name/);
    expect(err("const x = 1;")).toMatch(/Expected an interface/);
    expect(err(";")).toBe("No interface, type or enum found.");
    expect(err("  ")).toBe("Empty input");
  });

  it("reads escaped strings", () => {
    expect(json(`type A = "a\\"b"`).value).toBe('a"b');
  });
});
