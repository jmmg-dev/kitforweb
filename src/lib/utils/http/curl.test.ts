import { describe, expect, it } from "vitest";
import { parseCurl, toAngular, toAxios, toCurl, toFetch, type ParsedCurl } from "./curl";
import { jsToCurl } from "./curl-from-js";

function curl(command: string): ParsedCurl {
  const r = parseCurl(command);
  if (!r.ok) throw new Error(r.error);
  return r.curl;
}

const request = (extra: Partial<ParsedCurl>): ParsedCurl => ({
  url: "https://a.dev/x",
  method: "GET",
  headers: [],
  warnings: [],
  ...extra,
});

describe("parseCurl: flags", () => {
  it("reads --flag=value, attached values and the rest of the flags", () => {
    const c = curl(
      "curl --request=PATCH -HAccept:json -H bad --data-urlencode 'q=a b' --data-urlencode raw -F field -u ana -e https://ref -k --url a.dev/x -o out.txt -L",
    );
    expect(c).toMatchObject({
      url: "http://a.dev/x",
      method: "PATCH",
      body: "q=a%20b&raw",
      form: [["field", ""]],
      auth: { user: "ana", password: "" },
      warnings: ["insecure"],
    });
    expect(c.headers).toEqual([
      ["Accept", "json"],
      ["Referer", "https://ref"],
      ["Content-Type", "application/x-www-form-urlencoded"],
    ]);
  });

  it("sends -G data as the query string and -I as HEAD", () => {
    expect(curl("curl -G -d a=1 -d b=2 'https://a.dev/x?z=0'").url).toBe("https://a.dev/x?z=0&a=1&b=2");
    expect(curl("curl -I https://a.dev").method).toBe("HEAD");
    expect(curl("curl https://a.dev extra").url).toBe("https://a.dev");
  });

  it("reports what is not a cURL command", () => {
    expect(parseCurl("wget x")).toEqual({ ok: false, error: "not-curl" });
    expect(parseCurl("curl -L")).toEqual({ ok: false, error: "no-url" });
    expect(parseCurl("curl 'x")).toEqual({ ok: false, error: "quotes" });
    expect(parseCurl("curl -X")).toEqual({ ok: false, error: "no-url" });
  });
});

describe("cURL generators", () => {
  const form = request({
    method: "POST",
    headers: [
      ["Content-Type", "multipart/form-data"],
      ["X-Key", "1"],
    ],
    form: [
      ["name", "Ana"],
      ["avatar", "@ana.png"],
    ],
    auth: { user: "u", password: "p" },
  });

  it("writes cURL with -I, -X, auth and forms", () => {
    expect(toCurl(request({ method: "HEAD" }))).toBe("curl https://a.dev/x \\\n  -I\n");
    expect(toCurl(request({ method: "DELETE" }))).toContain("-X DELETE");
    const out = toCurl(form);
    expect(out).not.toContain("Content-Type");
    expect(out).toContain("-u u:p");
    expect(out).toContain("-F name=Ana");
    expect(out).toContain("-F avatar=@ana.png");
    expect(out).not.toContain("-X");
  });

  it("writes fetch with forms, text bodies and JSON responses", () => {
    const out = toFetch(form);
    expect(out).toContain('form.append("avatar", fileInput.files[0]); // ana.png');
    expect(out).toContain('form.append("name", "Ana");');
    expect(out).toContain("  body: form,");
    expect(out).toContain('Authorization: "Basic " + btoa("u:p"),');
    expect(out).not.toContain("Content-Type");
    const text = toFetch(request({ method: "POST", body: "a=1", headers: [["Accept", "application/json"]] }));
    expect(text).toContain('  body: "a=1",');
    expect(text).toContain("const data = await response.json();");
    expect(
      toFetch(request({ method: "POST", body: "{broken", headers: [["Content-Type", "application/json"]] })),
    ).toContain('  body: "{broken",');
  });

  it("writes axios with forms, auth and text bodies", () => {
    const out = toAxios(form);
    expect(out).toContain('form.append("avatar", fileInput.files[0]);');
    expect(out).toContain('  auth: { username: "u", password: "p" },');
    expect(out).toContain("  data: form,");
    expect(out).not.toContain("multipart");
    expect(toAxios(request({ method: "POST", body: "a=1" }))).toContain('  data: "a=1",');
    expect(toAxios(request({}))).not.toContain("headers");
  });

  it("writes Angular calls for every method", () => {
    const out = toAngular(form);
    expect(out).toContain('form.append("avatar", file);');
    expect(out).toContain('http.post("https://a.dev/x", form, { headers })');
    expect(toAngular(request({ method: "POST" }))).toContain('http.post("https://a.dev/x", null)');
    expect(toAngular(request({ method: "PUT", body: "a=1" }))).toContain('http.put("https://a.dev/x", "a=1")');
    expect(toAngular(request({ method: "GET" }))).toContain('http.get("https://a.dev/x")');
    expect(toAngular(request({ method: "OPTIONS" }))).toContain('http.request("OPTIONS", "https://a.dev/x", {  })');
    expect(toAngular(request({ method: "OPTIONS", body: "x", headers: [["A", "1"]] }))).toContain(
      'http.request("OPTIONS", "https://a.dev/x", { body: "x", headers })',
    );
  });
});

describe("jsToCurl: request styles", () => {
  const back = (code: string) => {
    const r = jsToCurl(code);
    if (!r.ok) throw new Error(r.error);
    return r;
  };

  it("reads axios(url, config), axios.request and axios with a base URL", () => {
    expect(back(`axios("https://a.dev/x", { method: "put", data: { a: 1 } })`).curl).toMatchObject({
      url: "https://a.dev/x",
      method: "PUT",
      body: '{"a":1}',
    });
    expect(back(`axios.request({ url: "/x", baseURL: "https://a.dev/", params: { q: ["a", "b"] } })`).curl.url).toBe(
      "https://a.dev/x?q=a&q=b",
    );
    expect(back(`axios.get("https://a.dev/x?a=1", { params: new HttpHeaders({ b: "2" }) })`).curl.url).toBe(
      "https://a.dev/x?a=1&b=2",
    );
    expect(back(`axios.delete("https://a.dev/x", { data: "raw" })`).curl.body).toBe("raw");
    expect(back(`axios.post("https://a.dev/x", body)`).curl.body).toBe("${body}");
    expect(back(`axios(config)`)).toMatchObject({ ok: true });
  });

  it("reads Angular http.request and typed calls", () => {
    expect(
      back(`this.http.request("PATCH", "https://a.dev/x", { body: { a: 1 }, params: { id: user.id } })`).curl,
    ).toMatchObject({ method: "PATCH", url: "https://a.dev/x?id=${user.id}", body: '{"a":1}' });
    expect(back(`http.request(method, "https://a.dev/x")`).curl.method).toBe("GET");
    expect(back(`http.post<Order>("https://a.dev/x", form, { headers })`).curl.method).toBe("POST");
  });

  it("reads fetch bodies of every kind", () => {
    expect(back(`fetch("https://a.dev", { body: new URLSearchParams({ a: "1" }) })`).curl).toMatchObject({
      method: "POST",
      body: "a=1",
      headers: [["Content-Type", "application/x-www-form-urlencoded"]],
    });
    expect(back(`fetch("https://a.dev", { method: "POST", body: { a: token } })`)).toMatchObject({
      curl: { body: '{"a":"${token}"}' },
      dynamic: ["token"],
    });
    expect(
      back(`const f = new FormData(); f.append("n", name); fetch("https://a.dev", { body: f })`).curl.form,
    ).toEqual([["n", "${name}"]]);
    expect(back(`fetch("https://a.dev", { headers: [["A", "1"]], body: null })`).curl).toMatchObject({
      method: "GET",
      headers: [["A", "1"]],
    });
    expect(back(`fetch("https://a.dev", { headers: h })`).curl.headers).toEqual([]);
  });

  it("keeps Authorization headers that are not user:password", () => {
    expect(back(`fetch("https://a.dev", { headers: { Authorization: "Basic !!!" } })`).curl.headers).toEqual([
      ["Authorization", "Basic !!!"],
    ]);
    expect(
      back(`fetch("https://a.dev", { headers: { Authorization: "Basic " + btoa("nocolon") } })`).curl.headers,
    ).toEqual([["Authorization", "Basic bm9jb2xvbg=="]]);
    expect(back(`axios.get("https://a.dev", { auth: { username: "u" } })`).curl.auth).toEqual({
      user: "u",
      password: "",
    });
  });

  it("reports code without a request", () => {
    expect(jsToCurl("  ")).toEqual({ ok: false, error: "empty" });
    expect(jsToCurl("console.log(1)")).toEqual({ ok: false, error: "no-request" });
    expect(jsToCurl("api.get('/x')")).toEqual({ ok: false, error: "no-request" });
    expect(jsToCurl("fetch()")).toEqual({ ok: false, error: "no-request" });
  });
});
