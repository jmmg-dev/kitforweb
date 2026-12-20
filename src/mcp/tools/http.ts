import { z } from "zod";
import { parseOpenApi } from "@/lib/utils/api/openapi";
import { urlDecode, urlEncodeAll } from "@/lib/utils/encoding/url-encode";
import { parseUrl } from "@/lib/utils/encoding/url-params";
import { parseCurl, toAngular, toAxios, toCurl, toFetch } from "@/lib/utils/http/curl";
import { jsToCurl } from "@/lib/utils/http/curl-from-js";
import { analyzeHeaders } from "@/lib/utils/http/headers";
import { generateMetaTags, LIMITS, type MetaInput } from "@/lib/utils/http/meta";
import { findStatus, statusClass, statusCodes } from "@/lib/utils/http/status";
import { parseUserAgent } from "@/lib/utils/http/user-agent";
import { converted, defineTool, flag, text } from "../define";

export const urlEncode = defineTool({
  description: "Encode text for a URL, or decode percent-encoded text. Encoding returns the three usual variants.",
  input: {
    mode: z.enum(["encode", "decode"]).describe("What to do with the input."),
    input: text("The text or the URL."),
    plus_as_space: flag('Only to decode: read "+" as a space, as forms do.'),
  },
  run({ mode, input, plus_as_space: plus = false }, context) {
    const link = { main: input, mode, plus };
    if (mode === "decode") return converted(urlDecode(input, plus), { lang: "text", link, context });
    const { component, uri, form } = urlEncodeAll(input);
    return {
      valid: true,
      code: [
        { lang: "text", title: "encodeURIComponent", text: component },
        { lang: "text", title: "encodeURI", text: uri },
        { lang: "text", title: "application/x-www-form-urlencoded", text: form },
      ],
      link,
    };
  },
});

export const urlParams = defineTool({
  description: "Split a URL into its parts: protocol, host, path, decoded query parameters and fragment.",
  input: { url: text("The URL, with placeholders instead of its tokens.") },
  run({ url }, { page }) {
    const link = { main: url };
    const r = parseUrl(url);
    if ("error" in r) return { valid: false, lines: [page("invalid")], link };
    const { protocol, host, pathname, params, hashParams, hash } = r.url;
    const list = (items: typeof params) => items.map(({ key, value }) => ({ key, value }));
    const parts = { protocol, host, pathname, params: list(params), hashParams: list(hashParams), hash };
    return { valid: true, code: [{ lang: "json", text: JSON.stringify(parts, null, 2) }], link };
  },
});

const GENERATORS = { fetch: toFetch, axios: toAxios, angular: toAngular } as const;

export const curlToFetch = defineTool({
  description:
    "Convert between a curl command and JavaScript code in both directions: curl to fetch, axios or Angular HttpClient, or any of them to curl.",
  input: {
    to: z
      .enum(["fetch", "axios", "angular", "curl"])
      .describe('Target: "curl" when the input is JavaScript code, any other when the input is a curl command.'),
    input: text("The curl command or the code, with placeholders instead of its tokens and passwords."),
  },
  run({ to, input }, { page }) {
    if (to === "curl") {
      const link = { main: input, direction: "1" };
      const r = jsToCurl(input);
      if (!r.ok) return { valid: false, lines: [page("errors.no-request")], link };
      return {
        valid: true,
        lines: r.dynamic.length ? [page("warnings.dynamic", { values: r.dynamic.join(", ") })] : [],
        code: [{ lang: "bash", title: "JavaScript → curl", text: toCurl(r.curl) }],
        link,
      };
    }
    const link = { main: input, direction: "0", target: to };
    const r = parseCurl(input);
    if (!r.ok) return { valid: false, lines: [page(`errors.${r.error}`)], link };
    const lang = to === "angular" ? "typescript" : "javascript";
    return {
      valid: true,
      lines: r.curl.warnings.map((w) => page(`warnings.${w}`)),
      code: [{ lang, title: `curl → ${to}`, text: GENERATORS[to](r.curl) }],
      link,
    };
  },
});

/** With more results than these, the status codes come without their explanation. */
const MAX_EXPLAINED = 5;

export const httpStatus = defineTool({
  description: "Look up HTTP status codes by number (404) or name (gateway). Returns what each one means.",
  input: { query: z.string().min(1).max(100).describe("A code, or part of its name.") },
  run({ query }, { page }) {
    const q = query.trim().toLowerCase();
    const exact = findStatus(Number(q));
    const found = exact
      ? [exact]
      : statusCodes.filter((s) => String(s.code).startsWith(q) || s.name.toLowerCase().includes(q));
    if (!found.length) return { valid: false, lines: [page("noResults")], link: {} };
    return {
      lines: found.map((s) => {
        const name = `${s.code} ${s.name} (${page(`classes.${statusClass(s.code)}`)})`;
        return found.length > MAX_EXPLAINED ? name : `${name}: ${page(`codes.${s.code}`)}`;
      }),
      link: { main: exact ? String(exact.code) : query },
    };
  },
});

export const httpHeaders = defineTool({
  description:
    "Analyze HTTP response headers: missing security headers and problems with CORS, cookies and cache, with their severity.",
  input: { headers: text("The raw headers, as curl -I prints them, with placeholders instead of the cookie values.") },
  run({ headers: input }, { t, page }) {
    const link = { main: input };
    const { status, headers, issues } = analyzeHeaders(input);
    if (!headers.length) return { valid: false, lines: [t("noHeaders")], link };
    return {
      lines: [
        `${status ? `${status.code}${status.text && ` ${status.text}`}, ` : ""}${t("headers", { headers: headers.length, findings: issues.length })}`,
        ...issues.map(
          (i) => `[${page(`severity.${i.severity}`)}] ${page(`issues.${i.id}`, { detail: i.detail ?? "" })}`,
        ),
      ],
      link,
    };
  },
});

export const userAgent = defineTool({
  description: "Read a User-Agent string: browser, engine, operating system, device and whether it is a bot.",
  input: { user_agent: text("The User-Agent string.") },
  run: ({ user_agent: main }) => ({
    code: [{ lang: "json", text: JSON.stringify(parseUserAgent(main), null, 2) }],
    link: { main },
  }),
});

export const metaTags = defineTool({
  description:
    "Generate the HTML meta tags of a page (title, description, Open Graph and Twitter) and check their length. The page previews how Google and the social networks show it.",
  input: {
    title: z.string().max(500).describe("Page title."),
    description: z.string().max(1000).describe("Page description."),
    url: z.string().max(2000).optional().describe("Canonical URL."),
    image: z.string().max(2000).optional().describe("URL of the 1200×630 image."),
    site_name: z.string().max(200).optional().describe("Name of the site."),
    type: z.enum(["website", "article", "product"]).optional().describe("Default: website."),
    twitter_site: z.string().max(100).optional().describe("Twitter (X) account of the site."),
    locale: z.string().max(20).optional().describe("Such as en_US."),
  },
  run({ title, description, url = "", image = "", type = "website", locale = "", ...rest }, { t }) {
    const siteName = rest.site_name ?? "";
    const meta: MetaInput = {
      title,
      description,
      url,
      image,
      siteName,
      type,
      twitterSite: rest.twitter_site ?? "",
      locale,
    };
    const tooLong = (name: "title" | "description") =>
      meta[name].length > LIMITS[name]
        ? [t("metaTooLong", { field: name, length: meta[name].length, limit: LIMITS[name] })]
        : [];
    return {
      lines: [...tooLong("title"), ...tooLong("description")],
      code: [{ lang: "html", text: generateMetaTags(meta) }],
      link: { main: JSON.stringify(meta) },
    };
  },
});

export const openapiViewer = defineTool({
  description: "Validate an OpenAPI 3 or Swagger 2 document (YAML or JSON) and list its operations and problems.",
  input: { document: text("The OpenAPI document.") },
  run({ document }, context) {
    const link = { main: document };
    const r = parseOpenApi(document);
    if (!r.ok) return { valid: false, lines: [context.error(r)], link };
    const { title, apiVersion, version, operations, issues } = r.doc;
    const list = operations.map((o) => `${o.method.toUpperCase()} ${o.path}${o.summary ? `: ${o.summary}` : ""}`);
    return {
      valid: issues.every((i) => i.severity !== "error"),
      lines: [
        `${title} ${apiVersion} (${version}), ${context.t("operations", { count: operations.length })}`,
        ...issues.map((i) => `[${context.t("severity", { level: i.severity })}] ${i.path}: ${i.message}`),
      ],
      code: list.length ? [{ lang: "text", text: list.join("\n") }] : [],
      link,
    };
  },
});
