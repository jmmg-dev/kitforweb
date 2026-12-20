import { XMLBuilder, XMLParser, XMLValidator } from "fast-xml-parser";
import { failWith, ok, type ConvertResult } from "../convert/result";
import { parseJsonStrict } from "../json/parse";

export type XmlCheck = { ok: true } | { ok: false; error: string; line: number; column: number };

export function validateXml(xml: string): XmlCheck {
  const r = XMLValidator.validate(xml, { allowBooleanAttributes: true });
  return r === true ? { ok: true } : { ok: false, error: r.err.msg, line: r.err.line, column: r.err.col };
}

type Params = Record<string, string | number>;

/**
 * fast-xml-parser only gives English messages, so each one is matched to a key of the "xmlErrors"
 * messages plus the values it carries (tag and attribute names). An unknown message stays in English.
 */
const XML_ERRORS: [RegExp, string, (m: RegExpExecArray) => Params][] = [
  [/^Invalid space after '<'\.$/, "spaceAfterOpen", () => ({})],
  [/^Tag '(.*)' is an invalid name\.$/, "invalidTagName", (m) => ({ name: m[1] })],
  [/^Attributes for '(.*)' have open quote\.$/, "attributeOpenQuote", (m) => ({ name: m[1] })],
  [/^Closing tag '(.*)' doesn't have proper closing\.$/, "closingTagUnfinished", (m) => ({ name: m[1] })],
  [/^Closing tag '(.*)' can't have attributes or invalid starting\.$/, "closingTagAttributes", (m) => ({ name: m[1] })],
  [/^Closing tag '(.*)' has not been opened\.$/, "closingTagNotOpened", (m) => ({ name: m[1] })],
  [
    /^Expected closing tag '(.*)' \(opened in line (\d+), col (\d+)\) instead of closing tag '(.*)'\.$/,
    "closingTagMismatch",
    (m) => ({
      expected: m[1],
      line: Number(m[2]),
      column: Number(m[3]),
      found: m[4],
      // <name> closed with </Name>: the message adds that names are case-sensitive.
      caseOnly: m[1].toLowerCase() === m[4].toLowerCase() ? "yes" : "no",
    }),
  ],
  [/^Multiple possible root nodes found\.$/, "multipleRoots", () => ({})],
  [/^char '&' is not expected\.$/, "bareAmpersand", () => ({})],
  [/^char '(.*)' is not expected\.$/s, "unexpectedChar", (m) => ({ char: m[1] })],
  [/^Extra text at the end$/, "textAfterRoot", () => ({})],
  [/^Start tag expected\.$/, "noRootElement", () => ({})],
  [/^Unclosed tag '(.*)'\.$/, "unclosedTag", (m) => ({ name: m[1] })],
  [/^Invalid '\[(.*)\]' found\.$/, "unclosedTags", (m) => ({ names: m[1].replace(/"\s*/g, "").replace(/,/g, ", ") })],
  [/^XML declaration allowed only at the start of the document\.$/, "declarationNotFirst", () => ({})],
  [/^Attribute '(.*)' has no space in starting\.$/, "attributeNoSpace", (m) => ({ name: m[1] })],
  [/^Attribute '(.*)' is without value\.$/, "attributeWithoutValue", (m) => ({ name: m[1] })],
  [/^boolean attribute '(.*)' is not allowed\.$/, "attributeWithoutValue", (m) => ({ name: m[1] })],
  [/^Attribute '(.*)' is an invalid name\.$/, "invalidAttributeName", (m) => ({ name: m[1] })],
  [/^Attribute '(.*)' is repeated\.$/, "attributeRepeated", (m) => ({ name: m[1] })],
];

/** Offset of a 1-based line and column, to mark the error in the editor. */
function offsetOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let l = 1; l < line; l++) {
    const next = text.indexOf("\n", offset);
    if (next < 0) break;
    offset = next + 1;
  }
  return Math.min(offset + Math.max(column - 1, 0), text.length);
}

/** The failed result of invalid XML: translatable code and values, position, and range in the input. */
function invalidXml(xml: string, check: Extract<XmlCheck, { ok: false }>): ConvertResult {
  const { error, line, column } = check;
  const result = { ok: false as const, error, line, column, offset: offsetOf(xml, line, column) };
  for (const [pattern, code, params] of XML_ERRORS) {
    const m = pattern.exec(check.error);
    if (m) return { ...result, code, params: params(m) };
  }
  return result;
}

export interface XmlJsonOptions {
  /** Prefix for attributes in JSON ("@_" → { "@_id": "7" }). */
  attributePrefix: string;
  /** Convert "42" and "true" to numbers and booleans. */
  parseValues: boolean;
}

export function xmlToJson(xml: string, { attributePrefix, parseValues }: XmlJsonOptions): ConvertResult {
  const check = validateXml(xml);
  if (!check.ok) return invalidXml(xml, check);
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: attributePrefix,
    textNodeName: "#text",
    parseTagValue: parseValues,
    parseAttributeValue: parseValues,
    allowBooleanAttributes: true,
    ignoreDeclaration: true,
    cdataPropName: "#cdata",
    commentPropName: "#comment",
  });
  return ok(JSON.stringify(parser.parse(xml), null, 2));
}

export function jsonToXml(
  json: string,
  { attributePrefix }: Pick<XmlJsonOptions, "attributePrefix">,
  indent = 2,
): ConvertResult {
  const parsed = parseJsonStrict(json);
  if (!parsed.ok) return parsed.result;
  const value = parsed.value;
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return failWith("xmlObject", "The JSON must be an object (its keys become the root elements).");
  const builder = new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: attributePrefix,
    textNodeName: "#text",
    cdataPropName: "#cdata",
    commentPropName: "#comment",
    format: true,
    indentBy: " ".repeat(indent),
    suppressEmptyNode: true,
  });
  const keys = Object.keys(value);
  const body = String(builder.build(value)).trim();
  const warnings =
    keys.length > 1
      ? [
          {
            text: "An XML document needs a single root element; the JSON has several top-level keys.",
            code: "xmlSingleRoot",
          },
        ]
      : undefined;
  return ok(`<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`, warnings);
}

type Token =
  | { kind: "open"; text: string; name: string; selfClosing: boolean }
  | { kind: "close"; text: string; name: string }
  | { kind: "text"; text: string }
  | { kind: "other"; text: string }; // declaration, comment, CDATA, doctype, processing instruction

function tokenize(xml: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < xml.length) {
    if (xml.startsWith("<!--", i)) {
      const end = xml.indexOf("-->", i);
      tokens.push({ kind: "other", text: xml.slice(i, end + 3) });
      i = end + 3;
    } else if (xml.startsWith("<![CDATA[", i)) {
      const end = xml.indexOf("]]>", i);
      tokens.push({ kind: "other", text: xml.slice(i, end + 3) });
      i = end + 3;
    } else if (xml.startsWith("<?", i) || xml.startsWith("<!", i)) {
      const end = xml.indexOf(">", i);
      tokens.push({ kind: "other", text: xml.slice(i, end + 1) });
      i = end + 1;
    } else if (xml[i] === "<") {
      // Find the closing ">" outside attribute quotes.
      let j = i + 1;
      let quote: string | null = null;
      for (; j < xml.length; j++) {
        if (quote) {
          if (xml[j] === quote) quote = null;
        } else if (xml[j] === '"' || xml[j] === "'") quote = xml[j];
        else if (xml[j] === ">") break;
      }
      const text = xml
        .slice(i, j + 1)
        .replace(/\s+/g, " ")
        .replace(/\s+(\/?>)$/, "$1");
      const name = /^<\/?\s*([^\s/>]+)/.exec(text)?.[1] ?? "";
      if (text.startsWith("</")) tokens.push({ kind: "close", text, name });
      else tokens.push({ kind: "open", text, name, selfClosing: text.endsWith("/>") });
      i = j + 1;
    } else {
      const end = xml.indexOf("<", i);
      // Kept as written: in mixed content the spaces next to a tag are part of the text.
      tokens.push({ kind: "text", text: xml.slice(i, end < 0 ? xml.length : end) });
      i = end < 0 ? xml.length : end;
    }
  }
  return tokens;
}

/** Index of the closing tag of each opening tag (the XML is validated first, so tags are balanced). */
function matchTags(tokens: Token[]): number[] {
  const closeOf = new Array<number>(tokens.length).fill(-1);
  const open: number[] = [];
  tokens.forEach((t, i) => {
    if (t.kind === "open" && !t.selfClosing) open.push(i);
    else if (t.kind === "close") {
      const o = open.pop();
      if (o !== undefined) closeOf[o] = i;
    }
  });
  return closeOf;
}

const isBlank = (t: Token) => t.kind === "text" && t.text.trim() === "";
const isCdata = (t: Token) => t.kind === "other" && t.text.startsWith("<![CDATA[");
const isComment = (t: Token) => t.kind === "other" && t.text.startsWith("<!--");

/**
 * Elements whose content stays on one line, as written:
 * - "mixed": text next to tags, comments or CDATA (`Hello <b>world</b>!`). Breaking it into lines,
 *   or dropping the spaces next to the tags, would change the text.
 * - "cdata": CDATA without other text. Moving it to its own line would add spaces to the value.
 */
function inlineKind(tokens: Token[], open: number, close: number, closeOf: number[]): "mixed" | "cdata" | null {
  let text = false;
  let cdata = false;
  let other = false;
  for (let j = open + 1; j < close; j++) {
    const t = tokens[j];
    if (t.kind === "text") text ||= t.text.trim() !== "";
    else if (isCdata(t)) cdata = true;
    else other = true;
    if (t.kind === "open" && !t.selfClosing) j = closeOf[j];
  }
  if (text && (cdata || other)) return "mixed";
  return cdata ? "cdata" : null;
}

/** An element in one piece: mixed content keeps its text as written; CDATA drops the indentation around it. */
function inline(tokens: Token[], open: number, close: number, kind: "mixed" | "cdata", dropComments: boolean) {
  return tokens
    .slice(open, close + 1)
    .filter((t) => !(dropComments && isComment(t)) && (kind === "mixed" || !isBlank(t)))
    .map((t) => t.text)
    .join("");
}

/**
 * Re-indents XML. Elements that only contain text stay on one line, and so do elements that mix text
 * with tags or hold CDATA, which are kept as written. Comments and CDATA are kept.
 */
export function formatXml(xml: string, indent = 2): ConvertResult {
  const check = validateXml(xml);
  if (!check.ok) return invalidXml(xml, check);
  const tokens = tokenize(xml.trim());
  const closeOf = matchTags(tokens);
  const pad = (d: number) => " ".repeat(indent * d);
  const lines: string[] = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "open" && !t.selfClosing) {
      const close = closeOf[i];
      const kind = inlineKind(tokens, i, close, closeOf);
      if (kind) {
        lines.push(pad(depth) + inline(tokens, i, close, kind, false));
        i = close;
        continue;
      }
      // Not mixed, so text can only be the single child: <name>Ada</name>. Or the element is empty.
      let next = i + 1;
      while (next < close && isBlank(tokens[next])) next++;
      if (next === close || tokens[next].kind === "text") {
        lines.push(pad(depth) + t.text + (next === close ? "" : tokens[next].text.trim()) + tokens[close].text);
        i = close;
        continue;
      }
      lines.push(pad(depth) + t.text);
      depth++;
    } else if (t.kind === "close") {
      depth = Math.max(0, depth - 1);
      lines.push(pad(depth) + t.text);
    } else if (!isBlank(t)) {
      lines.push(pad(depth) + t.text.trim());
    }
  }
  return ok(lines.join("\n") + "\n");
}

/** Removes indentation and comments; keeps text and CDATA, and the spaces of text mixed with tags. */
export function minifyXml(xml: string, keepComments = false): ConvertResult {
  const check = validateXml(xml);
  if (!check.ok) return invalidXml(xml, check);
  const tokens = tokenize(xml.trim());
  const closeOf = matchTags(tokens);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!keepComments && isComment(t)) continue;
    if (t.kind === "open" && !t.selfClosing && inlineKind(tokens, i, closeOf[i], closeOf) === "mixed") {
      out.push(inline(tokens, i, closeOf[i], "mixed", !keepComments));
      i = closeOf[i];
    } else if (!isBlank(t)) out.push(t.text.trim());
  }
  return ok(out.join(""));
}
