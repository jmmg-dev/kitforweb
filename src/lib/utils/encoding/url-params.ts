import { detectBase64, detectJwt } from "../detect/detectors";
import { base64UrlToText } from "./base64url";

export type ValueKind = "json" | "jwt" | "base64" | "url" | null;

export interface UrlParam {
  key: string;
  value: string;
  /** Position among the parameters with the same key (repeated keys). */
  occurrence: number;
  kind: ValueKind;
  /** Decoded Base64 text, pretty JSON or parsed nested URL. */
  preview?: string;
  nested?: ParsedUrl;
}

/** What a path segment looks like when it is data rather than a fixed part of the route. */
export type SegmentKind = "number" | "date" | "uuid" | "objectid" | "ulid" | "hex" | "jwt" | "base64" | null;

export interface PathSegment {
  /** Decoded text of the segment. */
  value: string;
  kind: SegmentKind;
  /** UUID version ("v4") or size of a hex value ("256 bits"). */
  detail?: string;
  /** Decoded Base64 text. */
  preview?: string;
}

export interface ParsedUrl {
  href: string;
  protocol: string;
  host: string;
  pathname: string;
  /** The path split at each "/", decoded: "/users/42" → users, 42. */
  segments: PathSegment[];
  params: UrlParam[];
  /** Fragment parsed as `a=1&b=2` (OAuth implicit flow, SPA routers). */
  hashParams: UrlParam[];
  /** Raw fragment when it is not a list of parameters. */
  hash: string;
}

export function classifyValue(value: string): { kind: ValueKind; preview?: string } {
  const v = value.trim();
  if (/^[[{]/.test(v)) {
    try {
      return { kind: "json", preview: JSON.stringify(JSON.parse(v), null, 2) };
    } catch {
      // not JSON
    }
  }
  if (detectJwt(v)) return { kind: "jwt" };
  if (/^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(v)) return { kind: "url" };
  if (v.length >= 12 && (detectBase64(v)?.confidence ?? 0) >= 0.5) {
    try {
      return { kind: "base64", preview: base64UrlToText(v) };
    } catch {
      // not text
    }
  }
  return { kind: null };
}

/**
 * Guesses whether a path segment is a value (an id, a date, a token) rather than a
 * fixed word of the route. Only a guess: the route template, which says so for sure,
 * lives on the server. Word-like segments ("search", "mi-articulo") stay unmarked.
 */
export function classifySegment(value: string): Omit<PathSegment, "value"> {
  const v = value.trim();
  if (/^\d+$/.test(v)) return { kind: "number" };
  if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))) return { kind: "date" };
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-([0-9a-f])[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(v);
  if (uuid) return { kind: "uuid", ...(/[1-8]/.test(uuid[1]) ? { detail: `v${uuid[1]}` } : {}) };
  // A MongoDB ObjectId is 12 bytes in hex; it starts with a timestamp, so mostly digits.
  if (/^[0-9a-f]{24}$/i.test(v) && /\d/.test(v)) return { kind: "objectid" };
  // ULID: 26 Crockford Base32 characters, the first one 0–7 (48-bit time).
  if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(v) && /\d/.test(v) && /[a-z]/i.test(v)) return { kind: "ulid" };
  if (/^[0-9a-f]{16,}$/i.test(v) && v.length % 2 === 0 && /\d/.test(v) && /[a-f]/i.test(v)) {
    return { kind: "hex", detail: `${v.length * 4} bits` };
  }
  if (detectJwt(v)) return { kind: "jwt" };
  // Base64 of text almost always mixes upper case, lower case and digits; a slug or a word does not.
  if (v.length >= 16 && /[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v)) {
    const { kind, preview } = classifyValue(v);
    if (kind === "base64") return { kind, preview };
  }
  return { kind: null };
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // a stray "%" that is not an escape
  }
}

function toParams(search: string, depth: number): UrlParam[] {
  const counts = new Map<string, number>();
  return [...new URLSearchParams(search)].map(([key, value]) => {
    const occurrence = counts.get(key) ?? 0;
    counts.set(key, occurrence + 1);
    const { kind, preview } = classifyValue(value);
    const nested = kind === "url" && depth < 3 ? parseUrl(value, depth + 1) : undefined;
    return { key, value, occurrence, kind, preview, ...(nested && "url" in nested ? { nested: nested.url } : {}) };
  });
}

/** Breaks a URL into its parts, decoding every parameter (also those in the `#` fragment). */
export function parseUrl(input: string, depth = 0): { url: ParsedUrl } | { error: "empty" | "invalid" } {
  const text = input.trim();
  if (!text) return { error: "empty" };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return { error: "invalid" };
  }
  const rawHash = url.hash.slice(1);
  const hashLooksLikeParams = /^[^/?]*=/.test(rawHash) || rawHash.startsWith("?");
  return {
    url: {
      href: url.href,
      protocol: url.protocol.replace(/:$/, ""),
      host: url.host,
      pathname: safeDecode(url.pathname),
      segments: url.pathname
        .split("/")
        .filter(Boolean)
        .map((raw) => {
          const value = safeDecode(raw);
          return { value, ...classifySegment(value) };
        }),
      params: toParams(url.search, depth),
      hashParams: hashLooksLikeParams ? toParams(rawHash.replace(/^\?/, ""), depth) : [],
      hash: hashLooksLikeParams ? "" : rawHash,
    },
  };
}

/** Encodes a path segment, leaving the characters a path allows as they are ("@user", "a:b"). */
function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/%(40|3A|2B|2C|3B|3D|24|26)/gi, (m) => decodeURIComponent(m));
}

/** Rebuilds the URL with edited parameters (and path segments), keeping their order. */
export function buildUrl(
  base: string,
  params: { key: string; value: string }[],
  hashParams?: { key: string; value: string }[],
  segments?: string[],
): string {
  const url = new URL(base);
  if (segments) {
    const trailing = url.pathname.length > 1 && url.pathname.endsWith("/") ? "/" : "";
    url.pathname = `/${segments.map(encodeSegment).join("/")}${trailing}`;
  }
  url.search = new URLSearchParams(params.map((p) => [p.key, p.value])).toString();
  if (hashParams && hashParams.length > 0) {
    url.hash = new URLSearchParams(hashParams.map((p) => [p.key, p.value])).toString();
  }
  return url.toString();
}
