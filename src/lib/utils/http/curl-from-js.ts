import type { SyntaxNode } from "@lezer/common";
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
  type Scope,
  UrlEncoded,
} from "../text/js-value";
import type { ParsedCurl } from "./curl";

/**
 * Reads a request written with fetch, axios or Angular's HttpClient — the code
 * this tool generates, or code written by hand — back into a cURL command.
 */

export type JsRequestResult =
  { ok: true; curl: ParsedCurl; dynamic: string[] } | { ok: false; error: "empty" | "no-request" };

const BODY_METHODS = new Set(["post", "put", "patch"]);
const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);

type Style = "fetch" | "axios" | "angular";

/** What kind of request call a node is, if any. */
function requestStyle(call: SyntaxNode, code: string): { style: Style; method?: string } | null {
  let callee = kids(call)[0];
  // http.post<Order>(…): the type arguments wrap the callee.
  if (callee?.name === "InstantiationExpression") callee = kids(callee)[0];
  if (!callee) return null;
  const text = code.slice(callee.from, callee.to).replace(/\s+/g, "");
  if (/^(window\.|globalThis\.|self\.)?fetch$/.test(text)) return { style: "fetch" };
  if (text === "axios") return { style: "axios" };
  const m = /^(.*)\.(\w+)$/.exec(text);
  if (!m) return null;
  const [, object, method] = m;
  const lower = method.toLowerCase();
  if (/^axios$/i.test(object) && (HTTP_METHODS.has(lower) || lower === "request"))
    return { style: "axios", method: lower === "request" ? undefined : lower };
  if (/(^|\.)(http|httpClient|_http)$/i.test(object) && (HTTP_METHODS.has(lower) || lower === "request"))
    return { style: "angular", method: lower === "request" ? undefined : lower };
  return null;
}

function findRequest(node: SyntaxNode, code: string): { call: SyntaxNode; style: Style; method?: string } | null {
  if (node.name === "CallExpression") {
    const style = requestStyle(node, code);
    if (style) return { call: node, ...style };
  }
  for (let c = node.firstChild; c; c = c.nextSibling) {
    const found = findRequest(c, code);
    if (found) return found;
  }
  return null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  !(v instanceof Dynamic) &&
  !(v instanceof FormValue) &&
  !(v instanceof UrlEncoded);

function headerEntries(value: unknown): [string, unknown][] {
  if (value instanceof HeadersValue) return value.entries;
  if (Array.isArray(value)) return value.filter(Array.isArray) as [string, unknown][];
  if (isRecord(value)) return Object.entries(value);
  return [];
}

function setDefaultHeader(headers: [string, string][], name: string, value: string) {
  if (!headers.some(([n]) => n.toLowerCase() === name.toLowerCase())) headers.push([name, value]);
}

/** Appends axios `params` / Angular `params` to the URL. */
function withParams(url: string, params: unknown): string {
  const entries = params instanceof HeadersValue ? params.entries : isRecord(params) ? Object.entries(params) : [];
  if (entries.length === 0) return url;
  const query = entries
    .flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x] as const) : [[k, v] as const]))
    .map(
      ([k, v]) => `${encodeURIComponent(k)}=${v instanceof Dynamic ? dynamicText(v) : encodeURIComponent(asText(v))}`,
    )
    .join("&");
  return url + (url.includes("?") ? "&" : "?") + query;
}

export function jsToCurl(code: string): JsRequestResult {
  if (!code.trim()) return { ok: false, error: "empty" };
  const tree = parseJs(code);
  const found = findRequest(tree.topNode, code);
  if (!found) return { ok: false, error: "no-request" };
  const { call, style } = found;
  const scope: Scope = collectScope(call, code);
  const argList = kids(call).find((k) => k.name === "ArgList");
  const args = argList ? kids(argList).map((a) => evaluate(a, code, scope)) : [];

  let url: unknown;
  let method: string | undefined;
  let headers: unknown;
  let body: unknown;
  let params: unknown;
  let auth: unknown;
  let jsonByDefault = false;

  if (style === "fetch") {
    const init = isRecord(args[1]) ? args[1] : {};
    url = args[0];
    method = typeof init.method === "string" ? init.method : undefined;
    headers = init.headers;
    body = init.body;
  } else if (style === "axios") {
    // axios(config), axios(url, config), axios.request(config), axios.get(url, config), axios.post(url, data, config)
    jsonByDefault = true;
    let config: Record<string, unknown> = {};
    if (!found.method) {
      if (typeof args[0] === "string" || args[0] instanceof Dynamic) {
        url = args[0];
        config = isRecord(args[1]) ? args[1] : {};
      } else config = isRecord(args[0]) ? args[0] : {};
      url ??= config.url;
      method = typeof config.method === "string" ? config.method : undefined;
      body = config.data;
    } else {
      url = args[0];
      method = found.method;
      if (BODY_METHODS.has(found.method)) {
        body = args[1];
        config = isRecord(args[2]) ? args[2] : {};
      } else config = isRecord(args[1]) ? args[1] : {};
      if (config.data !== undefined) body = config.data;
    }
    if (typeof config.baseURL === "string" && typeof url === "string" && !/^[a-z]+:\/\//i.test(url))
      url = config.baseURL.replace(/\/$/, "") + "/" + url.replace(/^\//, "");
    headers = config.headers;
    params = config.params;
    auth = config.auth;
  } else {
    // http.get(url, options), http.post(url, body, options), http.request(method, url, options)
    jsonByDefault = true;
    let options: Record<string, unknown> = {};
    if (!found.method) {
      method = typeof args[0] === "string" ? args[0] : undefined;
      url = args[1];
      options = isRecord(args[2]) ? args[2] : {};
      body = options.body;
    } else {
      method = found.method;
      url = args[0];
      if (BODY_METHODS.has(found.method)) {
        body = args[1];
        options = isRecord(args[2]) ? args[2] : {};
      } else options = isRecord(args[1]) ? args[1] : {};
    }
    headers = options.headers;
    params = options.params;
  }

  const dynamic = new Set<string>();
  const note = (v: unknown) => {
    if (v instanceof Dynamic) v.parts.forEach((p) => dynamic.add(p));
    else if (hasDynamic(v))
      JSON.stringify(v, (_, x) => {
        if (x instanceof Dynamic) x.parts.forEach((p) => dynamic.add(p));
        return x instanceof Dynamic ? null : x;
      });
  };

  note(url);
  const curl: ParsedCurl = {
    url: withParams(url instanceof Dynamic ? dynamicText(url) : asText(url ?? ""), params),
    method: (method ?? "").toUpperCase(),
    headers: [],
    warnings: [],
  };

  for (const [name, value] of headerEntries(headers)) {
    note(value);
    const text = value instanceof Dynamic ? dynamicText(value) : asText(value);
    // "Basic " + btoa("user:pass") reads back as -u user:pass.
    const basic = /^basic\s+([A-Za-z0-9+/=]+)$/i.exec(text);
    if (name.toLowerCase() === "authorization" && basic) {
      try {
        const decoded = atob(basic[1]);
        const at = decoded.indexOf(":");
        if (at >= 0) {
          curl.auth = { user: decoded.slice(0, at), password: decoded.slice(at + 1) };
          continue;
        }
      } catch {
        // not Base64: keep the header as it is
      }
    }
    curl.headers.push([name, text]);
  }
  if (isRecord(auth) && typeof auth.username === "string")
    curl.auth = { user: auth.username, password: typeof auth.password === "string" ? auth.password : "" };

  if (body instanceof FormValue) {
    curl.form = body.entries.map(([k, v]) => {
      note(v);
      return [k, v instanceof FileRef ? `@${v.name}` : v instanceof Dynamic ? dynamicText(v) : asText(v)];
    });
  } else if (body !== undefined && body !== null) {
    note(body);
    if (body instanceof UrlEncoded) {
      curl.body = body.text;
      setDefaultHeader(curl.headers, "Content-Type", "application/x-www-form-urlencoded");
    } else if (typeof body === "string") curl.body = body;
    else if (body instanceof Dynamic) curl.body = dynamicText(body);
    else {
      // An object: axios and HttpClient send it as JSON.
      curl.body = JSON.stringify(body, (_, x) => (x instanceof Dynamic ? dynamicText(x) : x));
      if (jsonByDefault) setDefaultHeader(curl.headers, "Content-Type", "application/json");
    }
  }

  curl.method ||= curl.body !== undefined || curl.form ? "POST" : "GET";
  if (!curl.url) return { ok: false, error: "no-request" };
  return { ok: true, curl, dynamic: [...dynamic] };
}
