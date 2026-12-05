import { describe, expect, it } from "vitest";
import {
  asText,
  collectScope,
  Dynamic,
  dynamicText,
  evaluate,
  FileRef,
  FormValue,
  hasDynamic,
  HeadersValue,
  kids,
  parseJs,
  unescapeJs,
  UrlEncoded,
} from "./js-value";

/** The value of the last statement of `code`, with the constants declared before it. */
function value(code: string): unknown {
  const statements = kids(parseJs(code).topNode);
  const last = statements.at(-1)!;
  const expr = last.name === "ExpressionStatement" ? kids(last)[0] : last;
  return evaluate(expr, code, collectScope(expr, code));
}

describe("js-value: literals", () => {
  it("reads strings, numbers, booleans and null", () => {
    expect(value(`"a\\tb"`)).toBe("a\tb");
    expect(value(`'it\\'s'`)).toBe("it's");
    expect(value(`1_000`)).toBe(1000);
    expect(value(`true`)).toBe(true);
    expect(value(`false`)).toBe(false);
    expect(value(`null`)).toBeNull();
  });

  it("unescapes every kind of escape", () => {
    expect(unescapeJs("\\u0041\\u{1F600}\\x42\\n\\0\\q")).toBe("A😀B\n\0q");
    expect(unescapeJs("a\\\nb")).toBe("ab");
  });

  it("evaluates unary operators on numbers and booleans", () => {
    expect(value(`-5`)).toBe(-5);
    expect(value(`+5`)).toBe(5);
    expect(value(`!true`)).toBe(false);
    expect(value(`!0`)).toBeInstanceOf(Dynamic);
    expect(value(`~5`)).toBeInstanceOf(Dynamic);
    expect(value(`!x`)).toBeInstanceOf(Dynamic);
  });

  it("adds numbers and concatenates strings", () => {
    expect(value(`1 + 2`)).toBe(3);
    expect(value(`"a" + 1`)).toBe("a1");
    expect(value(`2 * 3`)).toBeInstanceOf(Dynamic);
  });

  it("turns a concatenation with a variable into a template", () => {
    const v = value(`"Bearer " + token`) as Dynamic;
    expect(v).toBeInstanceOf(Dynamic);
    expect(v.template).toBe(true);
    expect(v.source).toBe("Bearer ${token}");
    expect(v.parts).toEqual(["token"]);
  });

  it("reads parenthesised and awaited expressions", () => {
    expect(value(`(("x"))`)).toBe("x");
    expect(value(`async function f() { return await ("y") }; await ("y")`)).toBe("y");
  });
});

describe("js-value: templates", () => {
  it("fills known values in", () => {
    expect(value("const id = 7; `/users/${id}`")).toBe("/users/7");
  });

  it("keeps unknown values as placeholders", () => {
    const v = value("`/users/${user.id}?q=${`${q}`}`") as Dynamic;
    expect(v.source).toBe("/users/${user.id}?q=${q}");
    expect(v.parts).toEqual(["user.id", "q"]);
  });

  it("leaves objects as placeholders", () => {
    const v = value("const o = { a: 1 }; `x${o}`") as Dynamic;
    expect(v.source).toBe("x${o}");
  });

  it("is plain text without placeholders", () => {
    expect(value("`a\\nb`")).toBe("a\nb");
  });
});

describe("js-value: arrays and objects", () => {
  it("reads nested literals", () => {
    expect(value(`({ a: [1, "b", { "c-d": null }], 2: true })`)).toEqual({ a: [1, "b", { "c-d": null }], "2": true });
  });

  it("spreads known arrays and objects", () => {
    expect(value(`const base = [1, 2]; [...base, 3]`)).toEqual([1, 2, 3]);
    const unknown = value(`[...other]`) as unknown[];
    expect(unknown[0]).toBeInstanceOf(Dynamic);
    expect(value(`const b = { x: 1 }; ({ ...b, y: 2, ...other })`)).toEqual({ x: 1, y: 2 });
  });

  it("uses variables for shorthand properties", () => {
    const v = value(`const headers = { a: "1" }; ({ headers, body })`) as Record<string, unknown>;
    expect(v.headers).toEqual({ a: "1" });
    expect(v.body).toBeInstanceOf(Dynamic);
  });

  it("skips methods and computed keys it cannot know", () => {
    expect(value(`const k = "key"; ({ m() {}, get g() { return 1 }, [k]: 1, [x]: 2 })`)).toEqual({ key: 1 });
  });

  it("reads members of known values", () => {
    expect(value(`const cfg = { api: { url: "u" }, list: ["a"] }; cfg.api.url`)).toBe("u");
    expect(value(`const cfg = { list: ["a"] }; cfg.list[0]`)).toBe("a");
    expect(value(`cfg.nope`)).toBeInstanceOf(Dynamic);
    expect(value(`const cfg = { a: 1 }; cfg.b`)).toBeInstanceOf(Dynamic);
  });

  it("treats files from inputs as file references", () => {
    expect(value(`fileInput.files[0]`)).toEqual(new FileRef("fileInput.files[0]"));
    expect(value(`files[1]`)).toBeInstanceOf(FileRef);
  });
});

describe("js-value: calls", () => {
  it("stringifies JSON with or without indentation", () => {
    expect(value(`JSON.stringify({ a: 1 })`)).toBe('{"a":1}');
    expect(value(`JSON.stringify({ a: 1 }, null, 2)`)).toBe('{\n  "a": 1\n}');
    expect(value(`JSON.stringify([1], null, "\\t")`)).toBe("[\n\t1\n]");
  });

  it("keeps JSON.stringify of run-time values dynamic", () => {
    const v = value(`JSON.stringify({ name, n: 1 })`) as Dynamic;
    expect(v.source).toBe('JSON.stringify({"name":"${name}","n":1})');
    expect((value(`JSON.stringify(data)`) as Dynamic).source).toBe("JSON.stringify(data)");
  });

  it("runs btoa, encodeURIComponent and String", () => {
    expect(value(`btoa("user:pass")`)).toBe("dXNlcjpwYXNz");
    expect(value(`btoa("ñ€")`)).toBeInstanceOf(Dynamic);
    expect(value(`encodeURIComponent("a b")`)).toBe("a%20b");
    expect(value(`String(5)`)).toBe("5");
    expect(value(`String(x)`)).toBeInstanceOf(Dynamic);
    expect(value(`doSomething()`)).toBeInstanceOf(Dynamic);
  });

  it("chains Angular HttpHeaders", () => {
    const v = value(`new HttpHeaders({ A: "1" }).set("a", "2").append("B", "3")`) as HeadersValue;
    expect(v.entries).toEqual([
      ["a", "2"],
      ["B", "3"],
    ]);
    expect(value(`other.set("a", "1")`)).toBeInstanceOf(Dynamic);
  });
});

describe("js-value: constructors", () => {
  it("builds headers from objects, arrays and other headers", () => {
    expect((value(`new Headers({ a: "1" })`) as HeadersValue).entries).toEqual([["a", "1"]]);
    expect((value(`new Headers([["a", "1"], "x"])`) as HeadersValue).entries).toEqual([["a", "1"]]);
    expect((value(`const h = new Headers({ a: "1" }); new Headers(h)`) as HeadersValue).entries).toEqual([["a", "1"]]);
    expect((value(`new Headers()`) as HeadersValue).entries).toEqual([]);
  });

  it("encodes URLSearchParams", () => {
    expect(String(value(`new URLSearchParams()`))).toBe("");
    expect(String(value(`new URLSearchParams("a=1&b=x y")`))).toBe("a=1&b=x+y");
    expect(String(value(`new URLSearchParams({ a: 1, b: "c" })`))).toBe("a=1&b=c");
    expect(String(value(`new URLSearchParams([["a", "1"]])`))).toBe("a=1");
    expect(value(`new URLSearchParams({ a: token })`)).toBeInstanceOf(Dynamic);
  });

  it("resolves URLs", () => {
    expect(value(`new URL("/x", "https://a.dev")`)).toBe("https://a.dev/x");
    expect(value(`new URL("https://a.dev")`)).toBe("https://a.dev/");
    expect(value(`new URL("nope")`)).toBeInstanceOf(Dynamic);
  });

  it("starts an empty FormData and leaves other classes dynamic", () => {
    expect(value(`new FormData()`)).toBeInstanceOf(FormValue);
    expect(value(`new Date()`)).toBeInstanceOf(Dynamic);
  });

  it("leaves unknown syntax dynamic", () => {
    expect(value(`a ? b : c`)).toBeInstanceOf(Dynamic);
  });
});

describe("js-value: scope", () => {
  it("follows FormData appends, with file names from comments or arguments", () => {
    const form = value(
      [
        `const form = new FormData();`,
        `form.append("name", "Ana");`,
        `form.append("avatar", fileInput.files[0]); // ana.png`,
        `form.append("doc", file, "cv.pdf");`,
        `form.append("raw", file);`,
        `form.append(key, "skipped");`,
        `form`,
      ].join("\n"),
    ) as FormValue;
    expect(form.entries).toEqual([
      ["name", "Ana"],
      ["avatar", new FileRef("ana.png")],
      ["doc", new FileRef("cv.pdf")],
      ["raw", new FileRef("file")],
    ]);
  });

  it("follows Headers set and append", () => {
    const h = value(
      [
        `const headers = new Headers({ A: "1" });`,
        `headers.set("a", "2");`,
        `headers.set("C", "3");`,
        `headers.append("C", "4");`,
        `headers.delete("C");`,
        `other.set("x", "y");`,
        `run();`,
        `headers`,
      ].join("\n"),
    ) as HeadersValue;
    expect(h.entries).toEqual([
      ["a", "2"],
      ["C", "3"],
      ["C", "4"],
    ]);
  });

  it("reads typed, exported and block-level constants", () => {
    expect(value(`export const a: string = "x"; a`)).toBe("x");
    expect(value(`let b; b`)).toBeInstanceOf(Dynamic);
    const code = `const outer = "o"; function f() { const inner = outer + "i"; return inner; }`;
    const expr = parseJs(code).resolveInner(code.lastIndexOf("inner") + 1, 1);
    expect(expr.name).toBe("VariableName");
    expect(evaluate(expr, code, collectScope(expr, code))).toBe("oi");
  });

  it("ignores export statements that are not variables", () => {
    expect(value(`export function f() {}; x`)).toBeInstanceOf(Dynamic);
  });
});

describe("js-value: text helpers", () => {
  it("shows values as text", () => {
    expect(asText("a")).toBe("a");
    expect(asText(new Dynamic("x"))).toBe("${x}");
    expect(asText(new Dynamic("a${x}", true))).toBe("a${x}");
    expect(asText(new UrlEncoded("a=1"))).toBe("a=1");
    expect(asText(null)).toBe("null");
    expect(asText(3)).toBe("3");
    expect(asText({ a: 1 })).toBe('{"a":1}');
    expect(dynamicText(4)).toBe("4");
  });

  it("finds run-time values anywhere", () => {
    expect(hasDynamic([1, new Dynamic("x")])).toBe(true);
    const form = new FormValue();
    form.entries.push(["a", new Dynamic("x")]);
    expect(hasDynamic(form)).toBe(true);
    expect(hasDynamic(new HeadersValue([["a", "1"]]))).toBe(false);
    expect(hasDynamic({ a: { b: new Dynamic("y") } })).toBe(true);
    expect(hasDynamic("plain")).toBe(false);
  });

  it("parses empty input without failing", () => {
    expect(evaluate(null, "", new Map())).toBeUndefined();
  });
});
