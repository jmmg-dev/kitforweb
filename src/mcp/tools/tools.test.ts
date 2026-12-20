import { describe, expect, it } from "vitest";
import { z } from "zod";
import { toolIds, type ToolId } from "@/config/tools";
import { locales, type Locale } from "@/i18n/routing";
import { createContext } from "../context";
import { mcpTools } from ".";

/** Runs a tool as the server does: the arguments go through its schema first. */
async function run(id: ToolId, args: Record<string, unknown> = {}, locale: Locale = "en") {
  const tool = mcpTools[id];
  const outcome = await tool.run(z.object(tool.input).parse(args), createContext(id, locale));
  const text = [...(outcome.lines ?? []), ...(outcome.code ?? []).flatMap((c) => [c.title ?? "", c.text])].join("\n");
  return { ...outcome, text };
}

type Case = [
  id: ToolId,
  args: Record<string, unknown>,
  valid: boolean | undefined,
  text: string | RegExp,
  link?: object,
];

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#f00" d="M0 0h24v24H0z"/></svg>';
const SCHEMA = '{"type":"object","properties":{"a":{"type":"number"}},"required":["a"]}';
const OPENAPI = `openapi: 3.0.0
info: {title: T, version: "1"}
paths:
  /a:
    get:
      summary: S
      responses: {"200": {description: ok}}`;

const cases: Case[] = [
  // JSON, XML and data
  ["json-format", { json: '{"b":1,"a":2}', sort_keys: true, mode: "minify" }, true, '{"a":2,"b":1}', { sorted: true }],
  ["json-format", { json: '{"a":1}', indent: "tab" }, true, '{\n\t"a": 1\n}', { indent: "tab" }],
  ["json-format", { json: '{"a":1}', indent: "4" }, true, '{\n    "a": 1\n}', { indent: 4 }],
  ["json-format", { json: '{"a":1,}' }, false, "(line 1, column 8)", { main: '{"a":1,}' }],
  ["json-diff", { left: '{"a":1,"b":2}', right: '{"a":3,"c":4}' }, true, /1 added, 1 removed, 1 changed/],
  ["json-diff", { left: '{"a":1,"b":2}', right: '{"b":2,"a":1}' }, true, "The two documents are equivalent."],
  ["json-diff", { left: "{", right: "[" }, false, /Original: .*\nModified: /],
  ["json-diff", { left: "[]", right: JSON.stringify([...Array(250).keys()]) }, true, "… 50 more"],
  [
    "json-schema",
    { action: "validate", schema: SCHEMA, data: '{"a":1}' },
    true,
    "The data is valid against the schema.",
  ],
  ["json-schema", { action: "validate", schema: SCHEMA, data: "{}" }, false, /\(root\): /],
  [
    "json-schema",
    { action: "validate", schema: SCHEMA, data: "{" },
    false,
    "The data is not valid JSON. An object is not closed",
  ],
  ["json-schema", { action: "validate", schema: SCHEMA }, false, "“data” is required."],
  ["json-schema", { action: "generate", data: '{"a":1}' }, true, '"type": "object"', { data: '{"a":1}' }],
  ["json-schema", { action: "generate", data: "{" }, false, /./],
  ["json-schema", { action: "zod" }, false, "“schema” is required."],
  ["json-schema", { action: "zod", schema: SCHEMA }, true, "z.object", { view: "zod" }],
  ["json-schema", { action: "openapi", schema: SCHEMA }, true, "openapi: 3.1", { view: "openapi" }],
  ["json-schema", { action: "openapi", schema: "{" }, false, "The schema is not valid JSON."],
  ["json-schema", { action: "zod", schema: "[]" }, false, "The schema must be a JSON object."],
  ["json-mock", { json: '{"email":"a@b.co"}', count: 2 }, true, "@", { count: "2" }],
  ["json-to-ts", { to: "typescript", input: '{"id":1}' }, true, "interface Root", { direction: "0" }],
  ["json-to-ts", { to: "typescript", input: "interface A { b: string }" }, false, 'to: "json"'],
  ["json-to-ts", { to: "json", input: "interface A { b: string }" }, true, '"b"', { direction: "1" }],
  ["json-csv", { to: "csv", input: '[{"a":1,"b":2}]', delimiter: "semicolon" }, true, "a;b", { direction: "0" }],
  ["json-csv", { to: "csv", input: '[{"a":1,"b":2}]' }, true, "a,b", { delimiter: "auto" }],
  ["json-csv", { to: "json", input: "a,b\n1,2" }, true, '"a"', { direction: "1" }],
  ["json-yaml", { to: "yaml", input: '{"a":[1]}' }, true, "a:", { direction: "0" }],
  ["json-yaml", { to: "json", input: "a: 1", indent: "4" }, true, '    "a": 1', { direction: "1" }],
  ["json-yaml", { to: "json", input: "a: [1" }, false, /./, { direction: "1" }],
  ["xml-format", { xml: "<a><b/></a>" }, true, "<a>\n  <b"],
  ["xml-format", { xml: "<a>\n  <b/>\n</a>", mode: "minify" }, true, /<a><b/],
  ["xml-format", { xml: "<a><b></a>" }, false, /\(line 1, column \d+\)/],
  ["xml-json", { to: "json", input: '<a id="1"/>' }, true, '"@_id": 1', { direction: "0" }],
  ["xml-json", { to: "xml", input: '{"a":{"b":1}}' }, true, "<b>1</b>", { direction: "1" }],
  // Encoding, dates and web
  ["base64", { mode: "encode", input: "hello" }, true, "aGVsbG8="],
  ["base64", { mode: "decode", input: "aGVsbG8=" }, true, "hello", { mode: "decode" }],
  ["base64", { mode: "decode", input: "a*b" }, false, "characters outside"],
  ["base64", { mode: "decode", input: "aGVsb" }, false, "length"],
  ["base64", { mode: "decode", input: "iVBORw0KGgoAAAANSUhEUg==" }, true, "Binary content (image/png"],
  ["base64", { mode: "decode", input: "//79" }, true, "unknown type"],
  ["uuid", { count: 3 }, undefined, /^\n([0-9a-f-]{36}\n?){3}$/],
  ["uuid", { version: "7", count: 1, braces: true }, undefined, "{", { version: 7 }],
  ["uuid", { check: "0190163d-8694-739b-aea5-966c26f8ad91" }, true, /Version 7.*Created: 2024/],
  ["uuid", { check: "f47ac10b-58cc-4372-a567-0e02b2c3d479" }, true, "Version 4"],
  ["uuid", { check: "nope" }, false, "This is not a valid UUID."],
  ["url-encode", { mode: "encode", input: "a b&c" }, true, "a%20b%26c"],
  ["url-encode", { mode: "decode", input: "a%20b+c", plus_as_space: true }, true, "a b c", { plus: true }],
  ["url-params", { url: "https://a.com/p?x=1#y" }, true, '"key": "x"'],
  ["url-params", { url: "http://" }, false, "look like a valid URL"],
  ["html-entities", { mode: "encode", input: "<b>" }, undefined, "&lt;b&gt;", { direction: "0" }],
  ["html-entities", { mode: "decode", input: "&lt;" }, undefined, "<", { direction: "1" }],
  ["unicode", { text: "a\u200b" }, undefined, /1 invisible character in the first 2[^]*\(invisible\)/],
  ["punycode", { to: "ascii", domains: "españa.es" }, true, "xn--espaa-rta.es", { direction: "0" }],
  ["punycode", { to: "unicode", domains: "xn--espaa-rta.es" }, true, "españa.es", { direction: "1" }],
  ["number-base", { action: "number", input: "255" }, true, /base 16: ff/i],
  ["number-base", { action: "number", input: "9", radix: "2" }, false, "base 2"],
  ["number-base", { action: "text_to_bytes", input: "A" }, true, "41", { direction: "toBytes" }],
  ["number-base", { action: "bytes_to_text", input: "41" }, true, "A", { direction: "toText" }],
  ["number-base", { action: "bytes_to_text", input: "ff" }, false, "UTF-8"],
  ["gzip", { mode: "decompress", input: "not gzip" }, false, "not valid compressed data"],
  ["timestamp", { input: "1700000000" }, true, "2023-11-14T22:13:20"],
  ["timestamp", { input: "nope" }, false, "not a timestamp"],
  ["timezones", { local: "2026-01-15T12:00", from: "Europe/Madrid", to: ["UTC"] }, true, /UTC: .*11:00/],
  ["timezones", { local: "2026-01-15T12:00", from: "Mars/Base", to: ["UTC"] }, false, "Mars/Base"],
  ["date-diff", { action: "difference", start: "2026-01-01", end: "2026-01-11" }, undefined, "10 days"],
  ["date-diff", { action: "difference", start: "2026-01-01" }, false, "“end” is required."],
  ["date-diff", { action: "add", start: "2026-01-01T10:00", days: 2 }, undefined, "2026-01-03T10:00", { op: "add" }],
  ["cron", { expression: "0 9 * * 1" }, true, "next (UTC): "],
  ["cron", { expression: "99 * * * *" }, false, /./],
  ["curl-to-fetch", { to: "fetch", input: "curl -k https://a.com" }, true, /--insecure[^]*fetch\(/],
  ["curl-to-fetch", { to: "angular", input: "curl https://a.com" }, true, "curl → angular", { target: "angular" }],
  ["curl-to-fetch", { to: "axios", input: "wget x" }, false, "must start with curl", { direction: "0" }],
  ["curl-to-fetch", { to: "curl", input: 'fetch("https://a.com")' }, true, "curl ", { direction: "1" }],
  [
    "curl-to-fetch",
    { to: "curl", input: 'fetch("https://a.com", { method: "POST", body: payload })' },
    true,
    /only known when the code runs \(payload\)/,
  ],
  ["curl-to-fetch", { to: "curl", input: "const a = 1" }, false, "contains no fetch"],
  ["http-status", { query: "404" }, undefined, "404 Not Found", { main: "404" }],
  ["http-status", { query: "gateway" }, undefined, /502[^]*504/, { main: "gateway" }],
  ["http-status", { query: "zzz" }, false, "No status code matches."],
  ["http-headers", { headers: "HTTP/2 200 OK\ncontent-type: text/html" }, undefined, /200 OK, 1 header,[^]*\[High\]/],
  ["http-headers", { headers: "server: x" }, undefined, /^1 header,/],
  ["http-headers", { headers: "nothing" }, false, "The input has no headers."],
  [
    "user-agent",
    { user_agent: "Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0" },
    undefined,
    "Firefox",
  ],
  ["meta-tags", { title: "T".repeat(90), description: "D" }, undefined, /The title has 90[^]*og:title/],
  ["openapi-viewer", { document: OPENAPI }, true, "GET /a: S"],
  ["openapi-viewer", { document: "a: [" }, false, /./],
  // Media and text
  ["svg-optimize", { svg: SVG }, true, /\d+ → \d+ bytes/],
  ["svg-optimize", { svg: "<svg" }, false, /./],
  ["qr", { content: "https://a.com" }, true, "Version 1 · 21×21"],
  ["qr", {}, false, "nothing to encode"],
  ["qr", { content: "x".repeat(5000) }, false, "exceeds the capacity"],
  ["qr", { wifi: { ssid: "home" } }, undefined, "writes the password on the page", { mode: "wifi" }],
  ["qr", { wifi: { ssid: "open", encryption: "nopass" } }, undefined, /^The page opens with the network filled in\.$/],
  ["qr", { contact: { first_name: "Ada" } }, undefined, "contact", { mode: "contact" }],
  ["markdown", { markdown: "# A\n\n## B" }, undefined, "  - B"],
  ["markdown", { markdown: "# A\n\n## B", table_of_contents: true }, undefined, "](#"],
  ["mermaid", { code: "flowchart TD\n A[Start] --> B" }, true, "flowchart"],
  ["mermaid", { code: "flowchart TD\n A[Start --> B" }, false, /./],
  ["sql-formatter", { sql: "select 1 from t", indent: "4" }, true, "SELECT"],
  ["sql-formatter", { sql: "select  1 -- c\nfrom t", mode: "minify" }, true, /select 1 from t/i],
  ["sql-formatter", { sql: "select 1 /* c", mode: "minify" }, false, "Unclosed comment"],
  ["sql-er", { sql: "CREATE TABLE a (id int primary key);" }, true, "erDiagram", { view: "diagram" }],
  ["sql-er", { sql: "select 1" }, false, "no CREATE TABLE"],
  ["text-diff", { left: "a\nb", right: "a\nc" }, undefined, /1 line added, 1 removed[^]*\+c/],
  [
    "text-diff",
    { left: "A", right: "a", ignore_case: true },
    undefined,
    "Both texts are identical.",
    { ignoreCase: true },
  ],
  [
    "regex-tester",
    { pattern: "(?<y>\\d{4})", tests: "in 2026\nno" },
    true,
    /✓ in 2026 .*"y":"2026"[^]*✗ no[^]*Explanation[^]*Capture group named/,
  ],
  ["regex-tester", { pattern: "a", flags: "gi", tests: "aA" }, true, '"a", "A"'],
  ["regex-tester", { pattern: "(", tests: "a" }, false, /./],
  ["regex-builder", { pattern: "a+", target: "python" }, true, "re."],
  ["regex-builder", { pattern: "(" }, false, /./],
  ["regex-library", { id: "email" }, undefined, /Matches: [^]*Does not match: /, { selectedId: "email" }],
  ["case-converter", { text: "hello world", style: "snake" }, undefined, "hello_world"],
  ["case-converter", { text: "helloWorld" }, undefined, /camelCase[^]*hello-world/],
  // Infrastructure and components
  ["docker-compose", { to: "compose", input: "docker run -p 80:80 nginx" }, true, "image: nginx", { direction: "0" }],
  ["docker-compose", { to: "compose", input: "docker run" }, false, "no image"],
  ["docker-compose", { to: "run", input: "services:\n  a:\n    image: nginx" }, true, "docker run", { direction: "1" }],
  ["docker-compose", { to: "run", input: "a: [" }, false, "The YAML is not valid."],
  ["cidr", { cidr: "10.0.0.0/24", address: "10.0.0.5", split_prefix: 25 }, true, /belongs to[^]*2 subnets \/25/],
  ["cidr", { cidr: "10.0.0.0/24", address: "10.1.0.5" }, true, "does not belong"],
  ["cidr", { cidr: "10.0.0.0/24", address: "zzz" }, true, "zzz: "],
  ["cidr", { cidr: "nope" }, false, "not a valid IP address"],
  ["chmod", { permissions: "777" }, true, /rwxrwxrwx[^]*Warning/],
  ["chmod", { permissions: "zzz" }, false, "Not a valid mode."],
  ["semver", { range: "^1.2.0", version: "1.3.0", list: ["2.0.0", "1.0.0"] }, true, /satisfies[^]*1\.0\.0, 2\.0\.0/],
  ["semver", { range: "^1.2.0", version: "2.0.0" }, true, "does not satisfy"],
  ["semver", { range: "^1.2.0", version: "x" }, false, "not a valid version"],
  ["html-to-jsx", { to: "jsx", input: '<p class="a">x</p>' }, true, "className", { direction: "0" }],
  ["html-to-jsx", { to: "html", input: '<p className="a">x</p>' }, true, 'class="a"', { direction: "1" }],
  ["svg-to-react", { to: "react", input: SVG }, true, "currentColor", { direction: "0" }],
  ["svg-to-react", { to: "react", input: "text" }, false, "not an SVG"],
  ["svg-to-react", { to: "svg", input: `const I = () => ${SVG};` }, true, "<svg", { direction: "1" }],
  ["svg-to-react", { to: "svg", input: "const a = 1" }, false, "no svg element"],
  ["playground", { html: "<p>" }, undefined, "isolated preview"],
  ["playground", {}, false, "At least one"],
  // CSS
  ["css-clamp", { min_size: 16, max_size: 32 }, true, "font-size: clamp("],
  ["css-clamp", { min_size: 16, max_size: 32, min_viewport: 900, max_viewport: 300 }, false, "viewport"],
  ["type-scale", {}, true, "clamp("],
  ["type-scale", { min_viewport: 900, max_viewport: 300 }, false, "must be wider"],
  ["px-rem", { css: "a { margin: 24px }" }, undefined, "1.5rem"],
  ["box-shadow", { css: "0 4px 12px rgb(0 0 0 / 0.15)" }, true, "4px 12px"],
  ["box-shadow", { css: "zzz" }, false, "not a valid value"],
  ["cubic-bezier", { css: "cubic-bezier(0.4, 0, 0.2, 1)" }, true, "cubic-bezier(0.4, 0, 0.2, 1)"],
  ["cubic-bezier", { css: "zzz" }, false, "not a valid value"],
  ["gradient", { css: "linear-gradient(90deg, #f00 0%, #00f 100%)" }, true, "linear-gradient("],
  ["color-converter", { color: "#f00" }, true, "red"],
  ["color-converter", { color: "zzz" }, false, "not a valid CSS color"],
  ["color-scale", { color: "#3366ff", format: "scss" }, true, "$brand"],
  ["color-scale", { color: "zzz" }, false, "not a valid CSS color"],
  ["contrast", { foreground: "#000", background: "#fff" }, undefined, /21\.00:1[^]*Normal text AAA: pass/],
  ["contrast", { foreground: "#aaa", background: "#fff" }, undefined, "Normal text AA: fail"],
  ["contrast", { foreground: "zzz", background: "#fff" }, false, "foreground: It is not"],
  ["contrast", { foreground: "#000", background: "zzz" }, false, "background: It is not"],
];

/** The tools that work with secrets. */
const SECRET: [ToolId, Record<string, unknown>][] = [
  ["jwt-decoder", {}],
  ["jwt-generator", { algorithm: "HS512" }],
  ["hash", {}],
  ["hmac", {}],
  ["bcrypt", {}],
  ["password-generator", {}],
  ["keypair", {}],
  ["x509", {}],
  ["env-json", { to: "json" }],
  ["env-json", { to: "env" }],
];
const PAGE_ONLY = ["favicon", "webp", "keyboard"] as const;

/** Arguments that make the tools answer in words, so the language shows. */
const SPOKEN: [ToolId, Record<string, unknown>, Record<Locale, string>][] = [
  ["json-format", { json: '{"a":1,}' }, { en: "line 1", es: "línea 1", fr: "ligne 1", pt: "linha 1" }],
  ["json-csv", { to: "csv", input: "[]" }, { en: "array", es: "array", fr: "tableau", pt: "array" }],
  ["favicon", {}, { en: "on the page", es: "en la página", fr: "sur la page", pt: "na página" }],
];

describe("MCP tools", () => {
  it.each(cases)("%s %j", async (id, args, valid, text, link) => {
    const outcome = await run(id, args);
    expect(outcome.valid, outcome.text).toBe(valid);
    if (typeof text === "string") expect(outcome.text).toContain(text);
    else expect(outcome.text).toMatch(text);
    if (link) expect(outcome.link).toMatchObject(link);
  });

  it("decompresses what it compressed", async () => {
    const packed = await run("gzip", { mode: "compress", input: "héllo" });
    const opened = await run("gzip", { mode: "decompress", input: packed.code![0]!.text });
    expect(opened.code![0]!.text).toBe("héllo");
    expect(opened.lines).toEqual(["Format: gzip"]);
  });

  it("generates the same mock data from the same seed", async () => {
    const args = { json: '{"name":"Ada"}', seed: 7 };
    expect((await run("json-mock", args)).text).toBe((await run("json-mock", args)).text);
  });

  // The promise of the MCP page: these only open their page, so the secret never gets here.
  it.each(SECRET)("%s %j never takes or returns the secret", async (id, args) => {
    const taken = /^(input|text|token|payload|key|secret|password|content|message|pem)$/;
    expect(Object.keys(mcpTools[id].input).filter((name) => taken.test(name))).toEqual([]);
    const outcome = await run(id, args);
    expect(outcome.text).toContain("only on the page");
    expect(outcome.code).toBeUndefined();
    expect(outcome.valid).toBeUndefined();
  });

  it("drops a Wi-Fi password sent anyway", async () => {
    const outcome = await run("qr", { wifi: { ssid: "home", password: "hunter2" } });
    expect(JSON.stringify(outcome)).not.toContain("hunter2");
  });

  it.each(PAGE_ONLY)("%s leads to its page, without content", async (id) => {
    const options = id === "webp" ? { quality: 80, maxWidth: 0 } : {};
    expect((await run(id)).link).toEqual(options);
  });

  it("opens the WebP converter with the options asked for", async () => {
    expect((await run("webp", { quality: 60, max_width: 1200 })).link).toEqual({ quality: 60, maxWidth: 1200 });
  });

  it.each(SPOKEN)("%s answers in the language of the user", async (id, args, words) => {
    const texts = await Promise.all(locales.map(async (locale) => (await run(id, args, locale)).text));
    locales.forEach((locale, i) => expect(texts[i], locale).toContain(words[locale]));
    expect(new Set(texts).size).toBe(locales.length);
  });

  it("has at least one case for every tool", () => {
    const tested = new Set<ToolId>([...cases, ...SECRET].map(([id]) => id).concat(PAGE_ONLY));
    expect(toolIds.filter((id) => !tested.has(id))).toEqual([]);
  });
});
