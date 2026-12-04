import { parser } from "@lezer/javascript";
import type { SyntaxNode, Tree } from "@lezer/common";

/**
 * Reads the values written in a piece of JavaScript/TypeScript (string, number and
 * object literals, constants, JSON.stringify…) without running it. Used to turn
 * generated code back into what it came from: fetch → cURL, JSX → HTML.
 */

const jsParser = parser.configure({ dialect: "jsx ts" });

export function parseJs(code: string): Tree {
  return jsParser.parse(code);
}

/** A value that depends on something only known at run time (a variable, a call). */
export class Dynamic {
  /**
   * @param source the expression (`user.id`), or for a template the text with its
   *   `${…}` placeholders (`/users/${user.id}`)
   * @param parts the run-time expressions it depends on
   */
  constructor(
    readonly source: string,
    readonly template = false,
    readonly parts: string[] = [source],
  ) {}
}

/** `new URLSearchParams(…)`: a form-encoded body (fetch sends it with its Content-Type). */
export class UrlEncoded {
  constructor(readonly text: string) {}
  toString() {
    return this.text;
  }
}

/** A file picked by the user (`fileInput.files[0]`, `file`). */
export class FileRef {
  constructor(readonly name: string) {}
}

/** The entries of a `new FormData()` filled with `.append()`. */
export class FormValue {
  readonly entries: [string, unknown][] = [];
}

/** `new HttpHeaders({...})`, `new Headers({...})`. */
export class HeadersValue {
  constructor(readonly entries: [string, unknown][]) {}
}

export type Scope = Map<string, unknown>;

const PUNCTUATION = new Set(["(", ")", ",", "{", "}", "[", "]", ":", ".", "?.", ";", "LineComment", "BlockComment"]);

/** Children that carry meaning (no brackets, commas or comments). */
export function kids(node: SyntaxNode): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  for (let c = node.firstChild; c; c = c.nextSibling) if (!PUNCTUATION.has(c.name)) out.push(c);
  return out;
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0" };

/** The text of a JS string literal ("…", '…' or the raw part of a template). */
export function unescapeJs(body: string): string {
  return body.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|\r?\n|[\s\S])/g, (_, e: string) => {
    if (e[0] === "u") return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ""), 16));
    if (e[0] === "x") return String.fromCharCode(parseInt(e.slice(1), 16));
    if (e === "\n" || e === "\r\n") return "";
    return ESCAPES[e] ?? e;
  });
}

/** Text shown for a value only known at run time: `${user.id}`. */
export function dynamicText(value: unknown): string {
  if (!(value instanceof Dynamic)) return String(value);
  return value.template ? value.source : `\${${value.source}}`;
}

/** Turns a value into the text it would be at run time, if it can be known. */
export function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Dynamic) return dynamicText(value);
  if (value instanceof UrlEncoded) return value.text;
  if (value === null || typeof value !== "object") return String(value);
  return JSON.stringify(value);
}

/** True when a value, or anything inside it, is only known at run time. */
export function hasDynamic(value: unknown): boolean {
  if (value instanceof Dynamic) return true;
  if (Array.isArray(value)) return value.some(hasDynamic);
  if (value instanceof FormValue) return value.entries.some(([, v]) => hasDynamic(v));
  if (value instanceof HeadersValue) return value.entries.some(([, v]) => hasDynamic(v));
  if (value && typeof value === "object") return Object.values(value).some(hasDynamic);
  return false;
}

function stringify(value: unknown, indent: unknown): unknown {
  if (hasDynamic(value)) return new Dynamic(`JSON.stringify(${describe(value)})`);
  return JSON.stringify(value, null, typeof indent === "number" || typeof indent === "string" ? indent : undefined);
}

function describe(value: unknown): string {
  if (value instanceof Dynamic) return value.source;
  try {
    return JSON.stringify(value, (_, v) => (v instanceof Dynamic ? `\${${v.source}}` : v));
  } catch {
    return "…";
  }
}

function propertyKey(node: SyntaxNode, code: string, scope: Scope): string | undefined {
  if (node.name === "PropertyDefinition" || node.name === "PropertyName") return code.slice(node.from, node.to);
  if (node.name === "String") return unescapeJs(code.slice(node.from + 1, node.to - 1));
  if (node.name === "Number") return String(Number(code.slice(node.from, node.to)));
  const v = evaluate(node, code, scope);
  return typeof v === "string" || typeof v === "number" ? String(v) : undefined;
}

/** The value of an expression node, or a Dynamic when it depends on run time. */
export function evaluate(node: SyntaxNode | null, code: string, scope: Scope): unknown {
  if (!node) return undefined;
  const src = code.slice(node.from, node.to);
  const c = kids(node);
  switch (node.name) {
    case "String":
      return unescapeJs(src.slice(1, -1));
    case "Number":
      return Number(src.replace(/_/g, ""));
    case "BooleanLiteral":
      return src === "true";
    case "null":
      return null;
    case "TemplateString": {
      let out = "";
      let pos = node.from + 1;
      const parts: string[] = [];
      for (const part of c) {
        if (part.name !== "Interpolation") continue;
        out += unescapeJs(code.slice(pos, part.from));
        const inner = kids(part).filter((k) => k.name !== "InterpolationStart" && k.name !== "InterpolationEnd")[0];
        const v = evaluate(inner, code, scope);
        if (v instanceof Dynamic) {
          out += dynamicText(v);
          parts.push(...v.parts);
        } else if (v !== null && typeof v === "object" && !(v instanceof UrlEncoded)) {
          const expr = code.slice(inner.from, inner.to);
          out += `\${${expr}}`;
          parts.push(expr);
        } else out += asText(v);
        pos = part.to;
      }
      out += unescapeJs(code.slice(pos, node.to - 1));
      return parts.length > 0 ? new Dynamic(out, true, parts) : out;
    }
    case "ParenthesizedExpression":
    case "AwaitExpression":
      return evaluate(c[c.length - 1], code, scope);
    case "UnaryExpression": {
      const v = evaluate(c[c.length - 1], code, scope);
      const op = code.slice(c[0].from, c[0].to);
      if (typeof v === "number") return op === "-" ? -v : op === "+" ? v : new Dynamic(src);
      if (op === "!" && !(v instanceof Dynamic)) return !v;
      return new Dynamic(src);
    }
    case "BinaryExpression": {
      const [a, op, b] = c;
      if (code.slice(op.from, op.to) !== "+") return new Dynamic(src);
      const left = evaluate(a, code, scope);
      const right = evaluate(b, code, scope);
      if (typeof left === "number" && typeof right === "number") return left + right;
      if (left instanceof Dynamic || right instanceof Dynamic) {
        // "Bearer " + token reads like the template `Bearer ${token}`.
        const parts = [left, right].flatMap((v) => (v instanceof Dynamic ? v.parts : []));
        return new Dynamic(asText(left) + asText(right), true, parts);
      }
      return asText(left) + asText(right);
    }
    case "ArrayExpression":
      return c.flatMap((el) => {
        if (el.name === "Spread") return [];
        if (el.prevSibling?.name === "Spread") {
          const v = evaluate(el, code, scope);
          return Array.isArray(v) ? v : [new Dynamic(`...${code.slice(el.from, el.to)}`)];
        }
        return [evaluate(el, code, scope)];
      });
    case "ObjectExpression": {
      const out: Record<string, unknown> = {};
      for (const prop of c) {
        if (prop.name !== "Property") continue;
        const p = kids(prop);
        if (p[0]?.name === "Spread") {
          const v = evaluate(p[1], code, scope);
          if (v && typeof v === "object" && !(v instanceof Dynamic)) Object.assign(out, v);
          continue;
        }
        // Methods and getters are not data.
        if (p.some((k) => k.name === "ParamList" || k.name === "Block")) continue;
        const key = propertyKey(p[0], code, scope);
        if (key === undefined) continue;
        // Shorthand `{ headers }`: the value is the variable of the same name.
        out[key] =
          p.length === 1
            ? scope.has(key)
              ? scope.get(key)
              : new Dynamic(key)
            : evaluate(p[p.length - 1], code, scope);
      }
      return out;
    }
    case "VariableName":
      return scope.has(src) ? scope.get(src) : new Dynamic(src);
    case "MemberExpression": {
      // fileInput.files[0], event.target.files[0]: a file chosen by the user.
      if (/\.files\[\d+\]$|^files\[\d+\]$/.test(src)) return new FileRef(src);
      const obj = evaluate(c[0], code, scope);
      const last = c[c.length - 1];
      const key = last.name === "PropertyName" ? src.slice(last.from - node.from) : propertyKey(last, code, scope);
      if (obj && typeof obj === "object" && !(obj instanceof Dynamic) && key !== undefined && key in obj)
        return (obj as Record<string, unknown>)[key];
      return new Dynamic(src);
    }
    case "CallExpression": {
      const callee = code.slice(c[0].from, c[0].to).replace(/<[\s\S]*>$/, "");
      const args = c.find((k) => k.name === "ArgList");
      const values = args ? kids(args).map((a) => evaluate(a, code, scope)) : [];
      if (callee === "JSON.stringify") return stringify(values[0], values[2]);
      if (callee === "btoa" && typeof values[0] === "string") {
        try {
          return btoa(values[0]);
        } catch {
          return new Dynamic(src);
        }
      }
      if (callee === "encodeURIComponent" && typeof values[0] === "string") return encodeURIComponent(values[0]);
      // new HttpHeaders().set("X-Key", "1").append(…): Angular's headers are immutable and chained.
      if (c[0].name === "MemberExpression" && /\.(set|append)$/.test(callee) && typeof values[0] === "string") {
        const target = evaluate(kids(c[0])[0], code, scope);
        if (target instanceof HeadersValue) {
          const entries = callee.endsWith(".set")
            ? target.entries.filter(([k]) => k.toLowerCase() !== (values[0] as string).toLowerCase())
            : [...target.entries];
          return new HeadersValue([...entries, [values[0], values[1]]]);
        }
      }
      if (callee === "String" && values.length === 1 && !(values[0] instanceof Dynamic)) return asText(values[0]);
      return new Dynamic(src);
    }
    case "NewExpression": {
      const ctor = c.find((k) => k.name === "VariableName");
      const name = ctor ? code.slice(ctor.from, ctor.to) : "";
      const args = c.find((k) => k.name === "ArgList");
      const values = args ? kids(args).map((a) => evaluate(a, code, scope)) : [];
      if (name === "FormData") return new FormValue();
      if (name === "HttpHeaders" || name === "Headers") {
        const init = values[0];
        if (init instanceof HeadersValue) return new HeadersValue([...init.entries]);
        if (Array.isArray(init)) return new HeadersValue(init.filter(Array.isArray) as [string, unknown][]);
        return new HeadersValue(init && typeof init === "object" ? Object.entries(init) : []);
      }
      if (name === "URLSearchParams") {
        const init = values[0];
        if (init === undefined) return new UrlEncoded("");
        if (typeof init === "string") return new UrlEncoded(new URLSearchParams(init).toString());
        if (init && typeof init === "object" && !hasDynamic(init))
          return new UrlEncoded(
            new URLSearchParams(
              Array.isArray(init)
                ? (init as [string, unknown][]).map(([k, v]) => [k, asText(v)])
                : Object.entries(init).map(([k, v]) => [k, asText(v)]),
            ).toString(),
          );
        return new Dynamic(src);
      }
      if (name === "URL" && typeof values[0] === "string") {
        try {
          return new URL(values[0], typeof values[1] === "string" ? values[1] : undefined).toString();
        } catch {
          return new Dynamic(src);
        }
      }
      return new Dynamic(src);
    }
    default:
      return new Dynamic(src);
  }
}

/**
 * Runs through the top-level statements, remembering `const`/`let` values and the
 * changes made to them (`form.append(…)`, `headers.set(…)`, `params.append(…)`),
 * so later expressions can use them.
 */
export function collectScope(at: SyntaxNode, code: string): Scope {
  const scope: Scope = new Map();
  // The file, then each block the node is inside (a function body, an Angular method).
  const blocks: SyntaxNode[] = [];
  for (let n: SyntaxNode | null = at; n; n = n.parent) if (n.name === "Script" || n.name === "Block") blocks.unshift(n);
  for (const block of blocks) readStatements(block, at.from, code, scope);
  return scope;
}

function readStatements(block: SyntaxNode, until: number, code: string, scope: Scope) {
  for (let stmt = block.firstChild; stmt && stmt.from < until; stmt = stmt.nextSibling) {
    let node: SyntaxNode | null = stmt;
    // export const …
    if (node.name === "ExportDeclaration") node = kids(node).find((k) => k.name === "VariableDeclaration") ?? null;
    if (!node) continue;
    if (node.name === "VariableDeclaration") {
      const c = kids(node);
      for (let i = 0; i < c.length; i++) {
        if (c[i].name !== "VariableDefinition") continue;
        const name = code.slice(c[i].from, c[i].to);
        const eq =
          c[i + 1]?.name === "Equals"
            ? c[i + 2]
            : c[i + 1]?.name === "TypeAnnotation" && c[i + 2]?.name === "Equals"
              ? c[i + 3]
              : undefined;
        if (eq) scope.set(name, evaluate(eq, code, scope));
      }
    } else if (node.name === "ExpressionStatement") {
      const call = kids(node)[0];
      if (call?.name !== "CallExpression") continue;
      const callee = kids(call)[0];
      if (callee?.name !== "MemberExpression") continue;
      const [obj, method] = [kids(callee)[0], kids(callee).at(-1)!];
      const target = scope.get(code.slice(obj.from, obj.to));
      const fn = code.slice(method.from, method.to);
      const args = kids(kids(call).find((k) => k.name === "ArgList")!).map((a) => evaluate(a, code, scope));
      // The file name the generated code leaves in a comment: form.append("avatar", fileInput.files[0]); // ana.png
      const next = stmt.nextSibling;
      const comment =
        next?.name === "LineComment" && !code.slice(stmt.to, next.from).includes("\n")
          ? code.slice(next.from + 2, next.to).trim()
          : "";
      if (target instanceof FormValue && fn === "append" && typeof args[0] === "string") {
        const value =
          args[1] instanceof FileRef || (args[1] instanceof Dynamic && /file/i.test(args[1].source))
            ? new FileRef(comment || (typeof args[2] === "string" ? args[2] : "file"))
            : args[1];
        target.entries.push([args[0], value]);
      } else if (target instanceof HeadersValue && (fn === "set" || fn === "append") && typeof args[0] === "string") {
        if (fn === "set") {
          const at = target.entries.findIndex(([k]) => k.toLowerCase() === (args[0] as string).toLowerCase());
          if (at >= 0) target.entries.splice(at, 1);
        }
        target.entries.push([args[0], args[1]]);
      }
    }
  }
}
