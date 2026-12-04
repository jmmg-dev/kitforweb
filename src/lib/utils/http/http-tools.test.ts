import { describe, expect, it } from "vitest";
import { tokenize } from "../shell/tokenize";
import { parseCurl, toAngular, toAxios, toCurl, toFetch } from "./curl";
import { jsToCurl } from "./curl-from-js";
import { analyzeHeaders, parseHeaders } from "./headers";
import { breadcrumbUrl, generateMetaTags, lengthStatus, truncate, type MetaInput } from "./meta";
// add-doc:off semver start
// import { bump, checkRange, sortVersions, versionDiff } from "./semver";
// add-doc:off semver end
import { findStatus, statusClass, statusCodes } from "./status";
// add-doc:off user-agent start
// import { parseUserAgent } from "./user-agent";
// add-doc:off user-agent end

describe("cURL tokenizer", () => {
  it("handles quotes, escapes and line continuations", () => {
    expect(tokenize(`curl 'https://a.com' \\\n  -H "X-A: \\"q\\"" --data-raw $'{"a":"b\\nc"}'`)).toEqual([
      "curl",
      "https://a.com",
      "-H",
      'X-A: "q"',
      "--data-raw",
      '{"a":"b\nc"}',
    ]);
    expect(tokenize('curl ^"https://a.com^" ^\n  -H ^"Accept: */*^"')).toEqual([
      "curl",
      "https://a.com",
      "-H",
      "Accept: */*",
    ]);
    expect(tokenize("curl 'unterminated")).toBeNull();
  });

  it("undoes the carets of Chrome's 'Copy as cURL (cmd)' in every character", () => {
    // Chrome escapes \ as \\, " as \" and then puts ^ before anything it is unsure of.
    const cmd = [
      'curl ^"https://a.com/x?status=paid^&page=2^" ^',
      '  -H ^"content-type: application/json^" ^',
      '  --data-raw ^"^{^\\^"name^\\^":^\\^"Ada^\\^",^\\^"path^\\^":^\\^"C:^\\^\\^\\^\\temp^\\^",^\\^"pct^\\^":^\\^"50^%^\\^"^}^" ^',
      "  --compressed",
    ].join("\n");
    expect(tokenize(cmd)).toEqual([
      "curl",
      "https://a.com/x?status=paid&page=2",
      "-H",
      "content-type: application/json",
      "--data-raw",
      '{"name":"Ada","path":"C:\\\\temp","pct":"50%"}',
      "--compressed",
    ]);
    // A line break inside a value is ^ plus two line breaks.
    expect(tokenize('curl ^"https://a.com^" --data-raw ^"line 1^\n\nline 2^"')).toEqual([
      "curl",
      "https://a.com",
      "--data-raw",
      "line 1\nline 2",
    ]);
    const parsed = parseCurl(cmd);
    expect(parsed.ok && JSON.parse(parsed.curl.body ?? "")).toEqual({ name: "Ada", path: "C:\\temp", pct: "50%" });
  });
});

describe("cURL parser", () => {
  const devtools = `curl 'https://api.example.com/v1/users?page=2' \\
  -H 'accept: application/json' \\
  -H 'authorization: Bearer abc123' \\
  -H 'content-type: application/json' \\
  --data-raw '{"name":"Ada","admin":true}' \\
  --compressed`;

  it("reads method, URL, headers and JSON body", () => {
    const r = parseCurl(devtools);
    if (!r.ok) throw new Error(r.error);
    expect(r.curl).toMatchObject({
      url: "https://api.example.com/v1/users?page=2",
      method: "POST",
      body: '{"name":"Ada","admin":true}',
    });
    expect(r.curl.headers).toContainEqual(["authorization", "Bearer abc123"]);
  });

  it("supports -X, -u, -b, -A, --json, -G and attached values", () => {
    const r = parseCurl(`curl -XPUT -u ada:secret -b 'sid=1' -A UA --json '{"a":1}' https://a.com/x`);
    if (!r.ok) throw new Error();
    expect(r.curl.method).toBe("PUT");
    expect(r.curl.auth).toEqual({ user: "ada", password: "secret" });
    expect(r.curl.headers).toEqual(
      expect.arrayContaining([
        ["Cookie", "sid=1"],
        ["User-Agent", "UA"],
        ["Content-Type", "application/json"],
      ]),
    );
    const g = parseCurl("curl -G https://a.com/search -d q=café -d page=2");
    expect(g.ok && g.curl.url).toBe("https://a.com/search?q=caf%C3%A9&page=2");
    expect(g.ok && g.curl.method).toBe("GET");
  });

  it("handles forms and form-encoded data", () => {
    const f = parseCurl("curl -F 'file=@photo.jpg' -F name=Ada https://a.com/upload");
    expect(f.ok && f.curl.form).toEqual([
      ["file", "@photo.jpg"],
      ["name", "Ada"],
    ]);
    expect(f.ok && f.curl.method).toBe("POST");
    const d = parseCurl("curl https://a.com -d a=1 -d b=2");
    expect(d.ok && d.curl.body).toBe("a=1&b=2");
    expect(d.ok && d.curl.headers).toContainEqual(["Content-Type", "application/x-www-form-urlencoded"]);
  });

  it("rejects non-curl input and missing URLs", () => {
    expect(parseCurl("wget https://a.com")).toEqual({ ok: false, error: "not-curl" });
    expect(parseCurl("curl -H 'a: b'")).toEqual({ ok: false, error: "no-url" });
    expect(parseCurl("curl 'oops")).toEqual({ ok: false, error: "quotes" });
  });

  it("generates fetch, axios and Angular code", () => {
    const r = parseCurl(devtools);
    if (!r.ok) throw new Error();
    const f = toFetch(r.curl);
    expect(f).toContain('await fetch("https://api.example.com/v1/users?page=2", {');
    expect(f).toContain('method: "POST",');
    expect(f).toContain('authorization: "Bearer abc123",');
    expect(f).toContain('"name": "Ada"');
    expect(f).toContain("await response.json()");
    expect(toAxios(r.curl)).toContain('method: "post",');
    expect(toAngular(r.curl)).toContain('http.post("https://api.example.com/v1/users?page=2", {');
    const form = parseCurl("curl -F a=1 https://a.com");
    expect(form.ok && toFetch(form.curl)).toContain("body: form,");
  });
});

describe("code → cURL", () => {
  const curlOf = (code: string) => {
    const r = jsToCurl(code);
    if (!r.ok) throw new Error(r.error);
    return r;
  };

  it("reads back the fetch, axios and Angular code this tool generates", () => {
    const command = `curl 'https://api.example.com/v1/users?page=2' \\
  -X PUT \\
  -H 'authorization: Bearer abc123' \\
  -H 'content-type: application/json' \\
  --data-raw '{"name":"Ada","admin":true}'`;
    const parsed = parseCurl(command);
    if (!parsed.ok) throw new Error(parsed.error);
    for (const generate of [toFetch, toAxios, toAngular]) {
      const { curl } = curlOf(generate(parsed.curl));
      expect(curl.url).toBe("https://api.example.com/v1/users?page=2");
      expect(curl.method).toBe("PUT");
      expect(JSON.parse(curl.body ?? "")).toEqual({ name: "Ada", admin: true });
      expect(curl.headers).toContainEqual(["authorization", "Bearer abc123"]);
    }
  });

  it("turns Basic auth, forms and files back into -u and -F", () => {
    const parsed = parseCurl(`curl -u ada:s3cret -F name=Ada -F avatar=@photo.png https://api.example.com/upload`);
    if (!parsed.ok) throw new Error(parsed.error);
    const { curl } = curlOf(toFetch(parsed.curl));
    expect(curl.auth).toEqual({ user: "ada", password: "s3cret" });
    expect(curl.form).toEqual([
      ["name", "Ada"],
      ["avatar", "@photo.png"],
    ]);
    expect(curl.method).toBe("POST");
  });

  it("reads hand-written axios with baseURL, params and a JSON object", () => {
    const { curl } = curlOf(`const api = 1;
await axios.post("/orders", { id: 7 }, { baseURL: "https://shop.dev/api/", params: { dry: true } });`);
    expect(curl.url).toBe("https://shop.dev/api/orders?dry=true");
    expect(curl.body).toBe('{"id":7}');
    expect(curl.headers).toContainEqual(["Content-Type", "application/json"]);
  });

  it("reads Angular's typed calls and HttpHeaders", () => {
    const { curl } = curlOf(
      `this.http.delete<void>("https://api.dev/items/3", { headers: new HttpHeaders().set("X-Key", "k1") })`,
    );
    expect(curl).toMatchObject({ url: "https://api.dev/items/3", method: "DELETE", headers: [["X-Key", "k1"]] });
  });

  it("resolves variables and reports the values it cannot know", () => {
    const r = curlOf(`const base = "https://api.dev";
const res = await fetch(\`\${base}/users/\${id}\`, { headers: { Authorization: "Bearer " + token } });`);
    expect(r.curl.url).toBe("https://api.dev/users/${id}");
    expect(r.curl.headers).toEqual([["Authorization", "Bearer ${token}"]]);
    expect(r.dynamic).toEqual(["id", "token"]);
  });

  it("rejects empty input and code without a request", () => {
    expect(jsToCurl("  ")).toEqual({ ok: false, error: "empty" });
    expect(jsToCurl("console.log(1)")).toEqual({ ok: false, error: "no-request" });
  });

  it("writes a cURL command that parses back to the same request", () => {
    const request = {
      url: "https://api.dev/it's",
      method: "PATCH",
      headers: [["Accept", "application/json"]] as [string, string][],
      body: `{"note":"it's"}`,
      warnings: [],
    };
    const out = toCurl(request);
    expect(out).toContain("-X PATCH \\\n  -H 'Accept: application/json'");
    const back = parseCurl(out);
    if (!back.ok) throw new Error(back.error);
    expect(back.curl).toMatchObject({ url: request.url, method: "PATCH", body: request.body });
    expect(toCurl({ url: "https://a.dev", method: "GET", headers: [], warnings: [] })).toBe("curl https://a.dev\n");
    expect(toCurl({ url: "https://a.dev", method: "HEAD", headers: [], warnings: [] })).toBe(
      "curl https://a.dev \\\n  -I\n",
    );
  });
});

describe("HTTP status codes", () => {
  it("knows every class and common code", () => {
    expect(statusClass(204)).toBe("success");
    expect(statusClass(418)).toBe("client");
    expect(statusClass(99)).toBeNull();
    expect(findStatus(429)?.name).toBe("Too Many Requests");
    expect(new Set(statusCodes.map((s) => s.code)).size).toBe(statusCodes.length);
  });
});

describe("HTTP headers analyser", () => {
  const raw = `HTTP/2 200
content-type: text/html; charset=utf-8
server: nginx/1.25.3
set-cookie: session=abc; Path=/
access-control-allow-origin: *
access-control-allow-credentials: true
x-frame-options: DENY
cache-control: max-age=3600`;

  it("parses the status line and headers", () => {
    const { status, headers } = parseHeaders(raw);
    expect(status).toEqual({ version: "HTTP/2", code: 200, text: "" });
    expect(headers.find((h) => h.key === "cache-control")).toMatchObject({ value: "max-age=3600", category: "cache" });
  });

  it("flags missing security headers and risky configurations", () => {
    const ids = analyzeHeaders(raw).issues.map((i) => i.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "missing-csp",
        "missing-hsts",
        "missing-nosniff",
        "cors-wildcard-credentials",
        "cookie-not-secure",
        "cookie-not-httponly",
        "cookie-no-samesite",
        "version-disclosure",
      ]),
    );
    expect(ids).not.toContain("missing-frame-protection");
    expect(ids).not.toContain("no-cache-policy");
  });

  it("is quiet for a well-configured response", () => {
    const good = analyzeHeaders(`HTTP/1.1 200 OK
Content-Security-Policy: default-src 'self'; frame-ancestors 'none'
Strict-Transport-Security: max-age=63072000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Cache-Control: no-store
Set-Cookie: id=1; Secure; HttpOnly; SameSite=Lax`);
    expect(good.issues).toEqual([]);
  });

  it("joins folded lines and ignores garbage", () => {
    const { headers } = parseHeaders("X-Long: a\n  b\nnot a header\n: empty");
    expect(headers).toEqual([{ name: "X-Long", value: "a b", key: "x-long", category: null }]);
  });
});

describe("Meta tags", () => {
  const input: MetaInput = {
    title: 'Tom & "Jerry"',
    description: "A description",
    url: "https://www.example.com/blog/post",
    image: "https://example.com/og.png",
    siteName: "Example",
    type: "article",
    twitterSite: "@example",
    locale: "es_ES",
  };

  it("generates escaped title, OG and Twitter tags", () => {
    const html = generateMetaTags(input);
    expect(html).toContain("<title>Tom &amp; &quot;Jerry&quot;</title>");
    expect(html).toContain('<meta property="og:type" content="article" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('<meta name="twitter:site" content="@example" />');
    expect(generateMetaTags({ ...input, image: "" })).toContain('content="summary"');
  });

  it("checks lengths and truncates at word boundaries", () => {
    expect(lengthStatus("", 60)).toBe("empty");
    expect(lengthStatus("short", 60)).toBe("short");
    expect(lengthStatus("x".repeat(61), 60)).toBe("long");
    expect(lengthStatus("A good title for a page", 60)).toBe("ok");
    expect(truncate("The quick brown fox jumps over the lazy dog", 20)).toBe("The quick brown fox…");
    expect(truncate("short", 20)).toBe("short");
  });

  it("builds Google-style breadcrumbs", () => {
    expect(breadcrumbUrl("https://www.example.com/blog/post")).toBe("example.com › blog › post");
    expect(breadcrumbUrl("not a url")).toBe("not a url");
  });
});

// add-doc:off user-agent start
// describe("User-Agent", () => {
//   it("parses a desktop Chrome on Windows", () => {
//     const r = parseUserAgent(
//       "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
//     );
//     expect(r).toMatchObject({
//       browser: { name: "Chrome", major: "124" },
//       engine: { name: "Blink" },
//       os: { name: "Windows" },
//       device: { type: "desktop" },
//     });
//     expect(r.bot).toBeUndefined();
//   });
//
//   it("parses an iPhone and recognises bots", () => {
//     const iphone = parseUserAgent(
//       "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
//     );
//     expect(iphone).toMatchObject({
//       browser: { name: "Mobile Safari" },
//       os: { name: "iOS", version: "17.4" },
//       device: { type: "mobile", model: "iPhone" },
//     });
//     expect(parseUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)").bot).toBe(
//       "Googlebot",
//     );
//     expect(parseUserAgent("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0)").bot).toBe(
//       "ClaudeBot (Anthropic)",
//     );
//     expect(parseUserAgent("curl/8.4.0").bot).toBe("curl");
//   });
// });
// add-doc:off user-agent end

// add-doc:off semver start
// describe("Semver", () => {
//   it("checks ranges and expands them", () => {
//     expect(checkRange("1.4.0", "^1.2.3")).toMatchObject({
//       ok: true,
//       satisfies: true,
//       comparators: [[">=1.2.3", "<2.0.0-0"]],
//       min: "1.2.3",
//     });
//     expect(checkRange("2.0.0", "^1.2.3")).toMatchObject({ ok: true, satisfies: false });
//     expect(checkRange("1.2.9", "~1.2.3")).toMatchObject({ satisfies: true });
//     expect(checkRange("1.3.0", "~1.2.3")).toMatchObject({ satisfies: false });
//     expect(checkRange("0.2.5", "^0.2.3")).toMatchObject({ satisfies: true, comparators: [[">=0.2.3", "<0.3.0-0"]] });
//     expect(checkRange("1.5.0", ">=1.0.0 <2.0.0 || 3.x")).toMatchObject({
//       satisfies: true,
//       comparators: [
//         [">=1.0.0", "<2.0.0"],
//         [">=3.0.0", "<4.0.0-0"],
//       ],
//     });
//   });
//
//   it("handles prereleases and coerces loose versions", () => {
//     expect(checkRange("1.3.0-beta.1", "^1.2.0")).toMatchObject({ satisfies: false });
//     expect(checkRange("1.3.0-beta.1", "^1.2.0", true)).toMatchObject({ satisfies: true });
//     expect(checkRange("v1.4", "^1.2.0")).toMatchObject({ satisfies: true });
//   });
//
//   it("rejects invalid input", () => {
//     expect(checkRange("1.0.0", "not a range!!")).toEqual({ ok: false, error: "range" });
//     expect(checkRange("banana", "^1.0.0")).toEqual({ ok: false, error: "version" });
//   });
//
//   it("sorts versions semantically and diffs them", () => {
//     expect(sortVersions(["1.10.0", "1.2.0", "v1.9.0", "1.2.0-beta", "nope"])).toEqual({
//       ok: true,
//       sorted: ["1.2.0-beta", "1.2.0", "1.9.0", "1.10.0"],
//       invalid: ["nope"],
//     });
//     expect(sortVersions(["1.0.0", "2.0.0"], true).sorted).toEqual(["2.0.0", "1.0.0"]);
//     expect(versionDiff("1.2.3", "2.0.0")).toBe("major");
//     expect(versionDiff("1.2.3", "1.2.4")).toBe("patch");
//     expect(versionDiff("1.2.3", "x")).toBe("invalid");
//     expect(bump("1.2.3", "minor")).toBe("1.3.0");
//     expect(bump("1.2.3", "prerelease")).toBe("1.2.4-beta.0");
//   });
// });
// add-doc:off semver end
