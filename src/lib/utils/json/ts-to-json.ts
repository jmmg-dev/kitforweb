import { failWith, ok, type ConvertResult, type MessageParams } from "../convert/result";

/**
 * TypeScript → sample JSON. A small parser for the type syntax people paste
 * (interfaces, type aliases, enums, unions, generics…) instead of shipping the
 * TypeScript compiler, and a deterministic generator: the same types always
 * give the same JSON, with realistic values guessed from the property names.
 */

// ---------------------------------------------------------------- tokens

type TokenKind = "ident" | "string" | "number" | "punct" | "eof";
interface Token {
  kind: TokenKind;
  value: string;
  line: number;
  column: number;
}

class TsSyntaxError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly line: number,
    readonly column: number,
    readonly params: MessageParams = {},
  ) {
    super(message);
  }
}

/** What the parser may expect, besides a given symbol. */
const EXPECTED = {
  name: "a name",
  declaration: "an interface, type or enum declaration",
  member: "an enum member",
  number: "a number",
  type: "a type",
  property: "a property name",
} as const;

const PUNCT = ["=>", "...", "{", "}", "[", "]", "(", ")", "<", ">", ",", ";", ":", "?", "|", "&", "=", ".", "-"];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let column = 1;
  const advance = (n: number) => {
    for (let k = 0; k < n; k++) {
      if (source[i] === "\n") {
        line++;
        column = 1;
      } else column++;
      i++;
    }
  };
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) advance(1);
    else if (source.startsWith("//", i)) {
      while (i < source.length && source[i] !== "\n") advance(1);
    } else if (source.startsWith("/*", i)) {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) throw new TsSyntaxError("tsComment", "Unclosed comment", line, column);
      advance(end + 2 - i);
    } else if (c === '"' || c === "'" || c === "`") {
      const startLine = line;
      const startColumn = column;
      let value = "";
      advance(1);
      while (i < source.length && source[i] !== c) {
        if (source[i] === "\\") {
          value += source[i + 1] ?? "";
          advance(2);
        } else {
          value += source[i];
          advance(1);
        }
      }
      if (i >= source.length) throw new TsSyntaxError("tsString", "Unclosed string", startLine, startColumn);
      advance(1);
      tokens.push({ kind: "string", value, line: startLine, column: startColumn });
    } else if (/[0-9]/.test(c)) {
      const m = source.slice(i).match(/^\d[\d_]*(\.\d+)?([eE][+-]?\d+)?/)!;
      tokens.push({ kind: "number", value: m[0].replace(/_/g, ""), line, column });
      advance(m[0].length);
    } else if (/[A-Za-z_$]/.test(c)) {
      const m = source.slice(i).match(/^[A-Za-z_$][\w$]*/)!;
      tokens.push({ kind: "ident", value: m[0], line, column });
      advance(m[0].length);
    } else {
      const p = PUNCT.find((s) => source.startsWith(s, i));
      if (!p) throw new TsSyntaxError("tsChar", `Unexpected character "${c}"`, line, column, { char: c });
      tokens.push({ kind: "punct", value: p, line, column });
      advance(p.length);
    }
  }
  tokens.push({ kind: "eof", value: "", line, column });
  return tokens;
}

// ---------------------------------------------------------------- AST

export type TypeNode =
  | { kind: "keyword"; name: string }
  | { kind: "literal"; value: string | number | boolean }
  | { kind: "array"; element: TypeNode }
  | { kind: "tuple"; elements: TypeNode[] }
  | { kind: "object"; members: Member[]; index?: TypeNode }
  | { kind: "union"; types: TypeNode[] }
  | { kind: "intersection"; types: TypeNode[] }
  | { kind: "ref"; name: string; args: TypeNode[] }
  | { kind: "function" };

interface Member {
  name: string;
  optional: boolean;
  type: TypeNode;
}

export interface Declaration {
  name: string;
  params: string[];
  type: TypeNode; // interfaces become an intersection of their bases and their body
  enumValue?: string | number;
}

const KEYWORDS = new Set([
  "string",
  "number",
  "bigint",
  "boolean",
  "null",
  "undefined",
  "void",
  "never",
  "symbol",
  "object",
  "any",
  "unknown",
]);

// ---------------------------------------------------------------- parser

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private get tok() {
    return this.tokens[this.pos];
  }
  private peek(offset = 1) {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }
  private is(value: string, token = this.tok) {
    return (token.kind === "punct" || token.kind === "ident") && token.value === value;
  }
  private next() {
    return this.tokens[this.pos++];
  }
  private eat(value: string) {
    if (this.is(value)) {
      this.pos++;
      return true;
    }
    return false;
  }
  private expect(value: string): Token {
    if (!this.is(value)) this.error(value);
    return this.next();
  }
  private error(expected: string): never {
    const t = this.tok;
    const end = t.kind === "eof";
    const kind = Object.hasOwn(EXPECTED, expected) ? (expected as keyof typeof EXPECTED) : null;
    throw new TsSyntaxError(
      "tsExpected",
      `Expected ${kind ? EXPECTED[kind] : `"${expected}"`} but found ${end ? "end of input" : `"${t.value}"`}`,
      t.line,
      t.column,
      { kind: kind ?? "symbol", symbol: expected, end: String(end), found: t.value },
    );
  }
  private ident(): string {
    if (this.tok.kind !== "ident") this.error("name");
    return this.next().value;
  }

  program(): Declaration[] {
    const declarations: Declaration[] = [];
    while (this.tok.kind !== "eof") {
      while (this.eat("export") || this.eat("declare") || this.eat("default")) {
        // modifiers
      }
      if (this.eat(";")) continue;
      if (this.is("import") || (this.is("{") && this.tokens[this.pos - 1]?.value === "export")) {
        this.skipStatement();
      } else if (this.eat("interface")) declarations.push(this.interfaceDeclaration());
      else if (this.is("type") && this.peek().kind === "ident") {
        this.next();
        declarations.push(this.typeDeclaration());
      } else if (this.eat("enum") || (this.eat("const") && this.eat("enum"))) {
        declarations.push(this.enumDeclaration());
      } else this.error("declaration");
    }
    return declarations;
  }

  private skipStatement() {
    while (this.tok.kind !== "eof" && !this.eat(";")) this.next();
  }

  private typeParams(): string[] {
    const params: string[] = [];
    if (!this.eat("<")) return params;
    while (!this.is(">")) {
      params.push(this.ident());
      if (this.eat("extends")) this.type();
      if (this.eat("=")) this.type();
      if (!this.eat(",")) break;
    }
    this.expect(">");
    return params;
  }

  private interfaceDeclaration(): Declaration {
    const name = this.ident();
    const params = this.typeParams();
    const bases: TypeNode[] = [];
    if (this.eat("extends")) {
      do bases.push(this.primary());
      while (this.eat(","));
    }
    const body = this.objectType();
    return { name, params, type: bases.length ? { kind: "intersection", types: [...bases, body] } : body };
  }

  private typeDeclaration(): Declaration {
    const name = this.ident();
    const params = this.typeParams();
    this.expect("=");
    const type = this.type();
    this.eat(";");
    return { name, params, type };
  }

  private enumDeclaration(): Declaration {
    const name = this.ident();
    this.expect("{");
    let first: string | number | undefined;
    while (!this.eat("}")) {
      if (this.tok.kind !== "ident" && this.tok.kind !== "string") this.error("member");
      this.next();
      let value: string | number | undefined;
      if (this.eat("=")) {
        const negative = this.eat("-");
        const t = this.next();
        value = t.kind === "number" ? Number(t.value) * (negative ? -1 : 1) : t.value;
      }
      first ??= value ?? 0;
      if (!this.eat(",")) {
        this.expect("}");
        break;
      }
    }
    return { name, params: [], type: { kind: "literal", value: first ?? 0 }, enumValue: first ?? 0 };
  }

  type(): TypeNode {
    // Conditional types: keep the "true" branch.
    const checked = this.union();
    if (this.eat("extends")) {
      this.union();
      this.expect("?");
      const whenTrue = this.type();
      this.expect(":");
      this.type();
      return whenTrue;
    }
    return checked;
  }

  private union(): TypeNode {
    this.eat("|");
    const types = [this.intersection()];
    while (this.eat("|")) types.push(this.intersection());
    return types.length === 1 ? types[0] : { kind: "union", types };
  }

  private intersection(): TypeNode {
    this.eat("&");
    const types = [this.postfix()];
    while (this.eat("&")) types.push(this.postfix());
    return types.length === 1 ? types[0] : { kind: "intersection", types };
  }

  private postfix(): TypeNode {
    let type = this.primary();
    while (this.is("[")) {
      this.next();
      if (this.eat("]")) type = { kind: "array", element: type };
      else {
        // Indexed access (T["key"]): not resolved, treated as unknown.
        this.type();
        this.expect("]");
        type = { kind: "keyword", name: "unknown" };
      }
    }
    return type;
  }

  private primary(): TypeNode {
    const t = this.tok;
    if (this.is("(")) return this.parenthesized();
    if (this.is("{")) return this.objectType();
    if (this.is("[")) return this.tuple();
    if (t.kind === "string") {
      this.next();
      return { kind: "literal", value: t.value };
    }
    if (t.kind === "number" || this.is("-")) {
      const negative = this.eat("-");
      const n = this.next();
      if (n.kind !== "number") this.error("number");
      return { kind: "literal", value: Number(n.value) * (negative ? -1 : 1) };
    }
    if (t.kind !== "ident") this.error("type");
    this.next();
    switch (t.value) {
      case "true":
      case "false":
        return { kind: "literal", value: t.value === "true" };
      case "keyof":
      case "typeof":
        this.postfix();
        return { kind: "keyword", name: "string" };
      case "readonly":
      case "unique":
        return this.postfix();
      case "new":
        return this.parenthesized();
      case "infer":
        this.ident();
        return { kind: "keyword", name: "unknown" };
    }
    if (KEYWORDS.has(t.value)) return { kind: "keyword", name: t.value };
    let name = t.value;
    while (this.is(".") && this.peek().kind === "ident") {
      this.next();
      name += `.${this.next().value}`;
    }
    const args: TypeNode[] = [];
    if (this.eat("<")) {
      do args.push(this.type());
      while (this.eat(","));
      this.expect(">");
    }
    return { kind: "ref", name, args };
  }

  /** `(T)` or a function type `(a: A) => R`. */
  private parenthesized(): TypeNode {
    const start = this.pos;
    this.expect("(");
    const looksLikeParams =
      this.is(")") ||
      this.is("...") ||
      (this.tok.kind === "ident" &&
        (this.is(":", this.peek()) || this.is("?", this.peek()) || this.is(",", this.peek())));
    if (!looksLikeParams) {
      const inner = this.type();
      this.expect(")");
      if (!this.is("=>")) return inner;
      this.pos = start;
      this.expect("(");
    }
    let depth = 1;
    while (depth > 0) {
      if (this.tok.kind === "eof") this.error(")");
      if (this.is("(")) depth++;
      else if (this.is(")")) depth--;
      this.next();
    }
    this.expect("=>");
    this.type();
    return { kind: "function" };
  }

  private tuple(): TypeNode {
    this.expect("[");
    const elements: TypeNode[] = [];
    while (!this.eat("]")) {
      const rest = this.eat("...");
      if (
        this.tok.kind === "ident" &&
        (this.is(":", this.peek()) || (this.is("?", this.peek()) && this.is(":", this.peek(2))))
      ) {
        this.next();
        this.eat("?");
        this.expect(":");
      }
      const type = this.type();
      this.eat("?");
      elements.push(rest && type.kind === "array" ? type.element : type);
      if (!this.eat(",")) {
        this.expect("]");
        break;
      }
    }
    return { kind: "tuple", elements };
  }

  private objectType(): TypeNode {
    this.expect("{");
    const members: Member[] = [];
    let index: TypeNode | undefined;
    while (!this.eat("}")) {
      this.eat("readonly");
      if (this.is("-") || this.is("+")) this.next();
      if (this.is("[")) {
        // Index signature `[key: string]: T` or mapped type `[K in Keys]: T`.
        this.next();
        this.ident();
        if (this.eat(":") || this.eat("in")) this.type();
        if (this.eat("as")) this.type();
        this.expect("]");
        if (this.is("-") || this.is("+")) this.next();
        this.eat("?");
        this.expect(":");
        index = this.type();
      } else {
        const t = this.tok;
        if (t.kind !== "ident" && t.kind !== "string" && t.kind !== "number") this.error("property");
        this.next();
        const optional = this.eat("?");
        if (this.is("(") || this.is("<")) {
          // Method signature: not data, skipped.
          if (this.is("<")) this.typeParams();
          this.parenthesizedParams();
          if (this.eat(":")) this.type();
        } else {
          this.expect(":");
          members.push({ name: t.value, optional, type: this.type() });
        }
      }
      if (!this.eat(";")) this.eat(",");
    }
    return { kind: "object", members, index };
  }

  private parenthesizedParams() {
    this.expect("(");
    let depth = 1;
    while (depth > 0) {
      if (this.tok.kind === "eof") this.error(")");
      if (this.is("(")) depth++;
      else if (this.is(")")) depth--;
      this.next();
    }
  }
}

export function parseTypeScript(source: string): Declaration[] {
  return new Parser(tokenize(source)).program();
}

// ---------------------------------------------------------------- sample values

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
const OMIT = Symbol("omit");
type Sample = Json | typeof OMIT;

const SAMPLE_DATE = "2024-05-01T10:00:00.000Z";

function sampleString(key: string): string {
  const k = key.toLowerCase().replace(/[_\-\s]/g, "");
  const has = (...words: string[]) => words.some((w) => k.includes(w));
  if (has("uuid", "guid")) return "3f2b8c1e-6a4d-4e2b-9f1a-2c7d5e8b9a01";
  if (has("email", "mail")) return "ada@example.com";
  if (has("password", "secret")) return "s3cr3t-P4ssw0rd";
  if (has("token")) return "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";
  if (/(date|at|time)$/.test(k) || has("timestamp")) return SAMPLE_DATE;
  if (has("avatar", "image", "photo", "picture", "thumbnail", "logo")) return "https://example.com/avatar.png";
  if (has("url", "website", "link", "href", "homepage")) return "https://example.com";
  if (has("firstname", "givenname")) return "Ada";
  if (has("lastname", "surname", "familyname")) return "Lovelace";
  if (has("username", "login", "handle", "nickname")) return "ada";
  if (k === "name" || has("fullname", "author", "displayname")) return "Ada Lovelace";
  if (has("phone", "mobile", "tel")) return "+44 20 7946 0958";
  if (has("city", "town")) return "London";
  if (has("countrycode")) return "GB";
  if (has("country")) return "United Kingdom";
  if (has("zip", "postal", "postcode")) return "SW1A 1AA";
  if (has("street", "address")) return "1 Example Street";
  if (has("company", "organization", "organisation")) return "Example Ltd";
  if (has("title", "subject", "headline")) return "Hello world";
  if (has("description", "bio", "summary", "body", "text", "comment", "message", "content", "note"))
    return "Lorem ipsum dolor sit amet.";
  if (has("color", "colour")) return "#22d3ee";
  if (has("currency")) return "EUR";
  if (has("locale", "lang")) return "en";
  if (has("status", "state")) return "active";
  if (has("role")) return "admin";
  if (has("slug")) return "hello-world";
  if (has("ip")) return "192.168.1.1";
  if (has("version")) return "1.0.0";
  if (k === "id" || k.endsWith("id") || has("code", "key", "sku", "ref")) return "abc123";
  return "text";
}

function sampleNumber(key: string): number {
  const k = key.toLowerCase().replace(/[_\-\s]/g, "");
  const has = (...words: string[]) => words.some((w) => k.includes(w));
  if (k === "id" || k.endsWith("id")) return 1;
  if (has("price", "amount", "cost", "salary", "balance")) return 19.99;
  if (has("age")) return 36;
  if (has("year")) return 2024;
  if (has("lat")) return 51.5074;
  if (has("lng", "lon")) return -0.1278;
  if (has("rating", "score", "stars")) return 4.5;
  if (has("percent", "ratio")) return 50;
  if (has("port")) return 8080;
  if (has("count", "total", "quantity", "qty", "size", "length")) return 3;
  if (/(date|at|time)$/.test(k) || has("timestamp")) return 1714557600;
  return 42;
}

/** "roles" → "role", "addresses" → "address", "categories" → "category". */
function singular(key: string): string {
  if (/ies$/i.test(key)) return key.slice(0, -3) + "y";
  if (/(ss|sh|ch|x)es$/i.test(key)) return key.slice(0, -2);
  if (/s$/i.test(key) && !/ss$/i.test(key)) return key.slice(0, -1);
  return key;
}

interface Context {
  declarations: Map<string, Declaration>;
  includeOptional: boolean;
  stack: string[];
  env: Map<string, TypeNode>;
  /** Types used but not declared. */
  unknown: Set<string>;
}

const isNullish = (t: TypeNode) =>
  t.kind === "keyword" && (t.name === "null" || t.name === "undefined" || t.name === "void" || t.name === "never");

function literalKeys(node: TypeNode, ctx: Context): string[] {
  if (node.kind === "literal") return [String(node.value)];
  if (node.kind === "union") return node.types.flatMap((t) => literalKeys(t, ctx));
  if (node.kind === "ref" && !node.args.length && ctx.env.has(node.name))
    return literalKeys(ctx.env.get(node.name)!, ctx);
  if (node.kind === "ref" && ctx.declarations.has(node.name))
    return literalKeys(ctx.declarations.get(node.name)!.type, ctx);
  return [];
}

function sample(node: TypeNode, key: string, ctx: Context): Sample {
  switch (node.kind) {
    case "literal":
      return node.value;
    case "function":
      return OMIT;
    case "keyword":
      return keywordSample(node.name, key);
    case "array": {
      const item = sample(node.element, singular(key), ctx);
      return item === OMIT ? [] : [item];
    }
    case "tuple":
      return node.elements.map((e, i) => sample(e, `${key}${i}`, ctx)).filter((v): v is Json => v !== OMIT);
    case "union": {
      const candidates = node.types.filter((t) => !isNullish(t));
      if (candidates.length === 0) return null;
      return sample(candidates[0], key, ctx);
    }
    case "intersection": {
      const merged: { [k: string]: Json } = {};
      for (const part of node.types) {
        const value = sample(part, key, ctx);
        if (value && typeof value === "object" && !Array.isArray(value)) Object.assign(merged, value);
      }
      return merged;
    }
    case "object": {
      const out: { [k: string]: Json } = {};
      for (const m of node.members) {
        if (m.optional && !ctx.includeOptional) continue;
        const value = sample(m.type, m.name, ctx);
        if (value !== OMIT) out[m.name] = value;
      }
      if (node.index) {
        const value = sample(node.index, "value", ctx);
        if (value !== OMIT) out.key = value;
      }
      return out;
    }
    case "ref":
      return refSample(node, key, ctx);
  }
}

function keywordSample(name: string, key: string): Sample {
  switch (name) {
    case "string":
      return sampleString(key);
    case "number":
      return sampleNumber(key);
    case "bigint":
      return 1;
    case "boolean":
      return true;
    case "null":
      return null;
    case "object":
      return {};
    case "undefined":
    case "void":
    case "never":
    case "symbol":
      return OMIT;
    default: // any, unknown
      return null;
  }
}

function refSample(node: Extract<TypeNode, { kind: "ref" }>, key: string, ctx: Context): Sample {
  const [a, b] = node.args;
  if (!node.args.length && ctx.env.has(node.name)) return sample(ctx.env.get(node.name)!, key, ctx);
  switch (node.name) {
    case "Array":
    case "ReadonlyArray":
    case "Set":
    case "ReadonlySet":
      return a ? sample({ kind: "array", element: a }, key, ctx) : [];
    case "Record": {
      const keys = a ? literalKeys(a, ctx) : [];
      const value = (k: string) => (b ? sample(b, k, ctx) : null);
      const entries = (keys.length ? keys : ["key"]).map((k) => [k, value(k)] as const);
      return Object.fromEntries(entries.filter((e): e is readonly [string, Json] => e[1] !== OMIT));
    }
    case "Map":
    case "ReadonlyMap":
    case "WeakMap":
      return {};
    case "Partial":
    case "Required":
    case "Readonly":
    case "NonNullable":
    case "Promise":
    case "Awaited":
      return a ? sample(a, key, ctx) : null;
    case "Pick":
    case "Omit": {
      const base = a ? sample(a, key, ctx) : {};
      if (!base || typeof base !== "object" || Array.isArray(base) || !b) return base;
      const keys = new Set(literalKeys(b, ctx));
      return Object.fromEntries(Object.entries(base).filter(([k]) => keys.has(k) === (node.name === "Pick")));
    }
    case "Date":
      return SAMPLE_DATE;
    case "String":
      return sampleString(key);
    case "Number":
      return sampleNumber(key);
    case "Boolean":
      return true;
    case "Object":
      return {};
  }
  const declaration = ctx.declarations.get(node.name);
  if (!declaration) {
    ctx.unknown.add(node.name);
    return null;
  }
  if (declaration.enumValue !== undefined) return declaration.enumValue;
  // Recursive types (a Tree with Tree children) stop at the second level.
  if (ctx.stack.includes(node.name)) return null;
  const env = new Map(ctx.env);
  declaration.params.forEach((p, i) => env.set(p, node.args[i] ?? { kind: "keyword", name: "unknown" }));
  return sample(declaration.type, key, { ...ctx, env, stack: [...ctx.stack, node.name] });
}

// ---------------------------------------------------------------- entry point

export interface TsToJsonOptions {
  /** Type to start from; when it is not declared, the type no other type uses. */
  rootName?: string;
  includeOptional?: boolean;
}

/** Names referenced anywhere inside a type node. */
function references(node: TypeNode, out = new Set<string>()): Set<string> {
  switch (node.kind) {
    case "ref":
      out.add(node.name);
      node.args.forEach((n) => references(n, out));
      break;
    case "array":
      references(node.element, out);
      break;
    case "tuple":
    case "union":
    case "intersection":
      (node.kind === "tuple" ? node.elements : node.types).forEach((n) => references(n, out));
      break;
    case "object":
      node.members.forEach((m) => references(m.type, out));
      if (node.index) references(node.index, out);
  }
  return out;
}

export function pickRoot(declarations: Declaration[], rootName?: string): Declaration {
  const named = rootName && declarations.find((d) => d.name === rootName);
  if (named) return named;
  const used = new Set<string>();
  for (const d of declarations) for (const r of references(d.type)) if (r !== d.name) used.add(r);
  return declarations.find((d) => d.enumValue === undefined && !used.has(d.name)) ?? declarations[0];
}

/** Generates a sample JSON document from TypeScript interfaces, type aliases and enums. */
export function tsToJson(source: string, { rootName, includeOptional = true }: TsToJsonOptions = {}): ConvertResult {
  if (!source.trim()) return failWith("emptyInput", "Empty input");
  let declarations: Declaration[];
  try {
    declarations = parseTypeScript(source);
  } catch (e) {
    if (e instanceof TsSyntaxError)
      return failWith(e.code, e.message, { params: e.params, line: e.line, column: e.column });
    throw e;
  }
  if (declarations.length === 0) return failWith("tsNoTypes", "No interface, type or enum found.");
  const root = pickRoot(declarations, rootName);
  const ctx: Context = {
    declarations: new Map(declarations.map((d) => [d.name, d])),
    includeOptional,
    stack: [],
    env: new Map(),
    unknown: new Set(),
  };
  const value = refSample({ kind: "ref", name: root.name, args: [] }, "", ctx);
  const warnings = [...ctx.unknown].map((name) => ({
    text: `Unknown type "${name}": left as null.`,
    code: "tsUnknownType",
    params: { name },
  }));
  return ok(JSON.stringify(value === OMIT ? null : value, null, 2), warnings);
}

/** True when the text looks like TypeScript declarations rather than JSON. */
export function looksLikeTypeScript(text: string): boolean {
  return /^\s*(?:\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*(?:export\s+)?(?:declare\s+)?(?:interface|type|enum|const\s+enum)\s+[A-Za-z_$]/.test(
    text,
  );
}
