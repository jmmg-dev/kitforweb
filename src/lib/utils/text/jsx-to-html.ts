import type { SyntaxNode } from "@lezer/common";
import { ATTRIBUTE_NAMES } from "./html-to-jsx";
import { asText, collectScope, Dynamic, evaluate, kids, parseJs, type Scope } from "./js-value";

/**
 * JSX back into HTML (or the SVG inside a React icon component): the markup a
 * component renders when its values are known. Runs nothing: constants and the
 * default values of the props are read from the code.
 */

export interface JsxToHtmlOptions {
  /** "svg": take the first <svg> element and write it as a standalone SVG file. */
  mode?: "html" | "svg";
}

export type JsxWarning = "expressions" | "components" | "spread";

export type JsxToHtmlResult =
  { ok: true; output: string; warnings: JsxWarning[] } | { ok: false; error: "empty" | "no-jsx" | "not-svg" };

/** React name → HTML name, the reverse of html-to-jsx (viewBox and the like keep their case: SVG is case-sensitive). */
const HTML_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(ATTRIBUTE_NAMES)
    .filter(([html]) => html !== "viewbox" && html !== "preserveaspectratio")
    .map(([html, react]) => [react, html]),
);

/** SVG attributes written in camelCase in SVG itself; every other camelCase one is kebab-case there. */
const SVG_CAMEL = new Set([
  "viewBox",
  "preserveAspectRatio",
  "gradientUnits",
  "gradientTransform",
  "patternUnits",
  "patternContentUnits",
  "patternTransform",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
  "filterUnits",
  "primitiveUnits",
  "markerUnits",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "pathLength",
  "textLength",
  "lengthAdjust",
  "spreadMethod",
  "startOffset",
  "stdDeviation",
  "baseFrequency",
  "numOctaves",
  "stitchTiles",
  "kernelMatrix",
  "kernelUnitLength",
  "tableValues",
  "diffuseConstant",
  "specularConstant",
  "specularExponent",
  "surfaceScale",
  "limitingConeAngle",
  "pointsAtX",
  "pointsAtY",
  "pointsAtZ",
  "xChannelSelector",
  "yChannelSelector",
  "edgeMode",
  "targetX",
  "targetY",
  "keyPoints",
  "keySplines",
  "keyTimes",
  "calcMode",
  "repeatCount",
  "repeatDur",
  "attributeName",
  "attributeType",
  "requiredExtensions",
  "systemLanguage",
]);

/** CSS properties React leaves without "px" when given a number. */
const UNITLESS = new Set([
  "animationIterationCount",
  "aspectRatio",
  "columnCount",
  "columns",
  "fillOpacity",
  "flex",
  "flexGrow",
  "flexShrink",
  "floodOpacity",
  "fontWeight",
  "gridArea",
  "gridColumn",
  "gridRow",
  "lineClamp",
  "lineHeight",
  "opacity",
  "order",
  "orphans",
  "scale",
  "stopOpacity",
  "strokeDasharray",
  "strokeDashoffset",
  "strokeMiterlimit",
  "strokeOpacity",
  "strokeWidth",
  "tabSize",
  "widows",
  "zIndex",
  "zoom",
]);

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

/** Marker for `{/* … *\/}` comments, which the JSX grammar does not read as children. */
const COMMENT = "\u0001kfw-comment:";

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const escapeText = (s: string) =>
  s
    .replace(/&(?![a-zA-Z]+;|#\d+;|#x[\da-fA-F]+;)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
const escapeAttr = (s: string) => s.replace(/&(?![a-zA-Z]+;|#\d+;|#x[\da-fA-F]+;)/g, "&amp;").replace(/"/g, "&quot;");

/** `{ maxWidth: "420px", zIndex: 2 }` → `max-width: 420px; z-index: 2`. */
export function objectToStyle(style: Record<string, unknown>): string {
  return Object.entries(style)
    .filter(([, v]) => v !== null && v !== undefined && v !== false && v !== "")
    .map(([key, v]) => {
      const prop = key.startsWith("--")
        ? key
        : kebab(key)
            .replace(/^(webkit|moz|o)-/, "-$1-")
            .replace(/^ms-/, "-ms-");
      const value =
        typeof v === "number" && v !== 0 && !UNITLESS.has(key) && !key.startsWith("--") ? `${v}px` : asText(v);
      return `${prop}: ${value}`;
    })
    .join("; ");
}

/** JSX text as React renders it: lines trimmed, line breaks with their indentation removed. */
function jsxText(raw: string): string {
  const lines = raw.split(/\r?\n/);
  if (lines.length === 1) return raw;
  return lines
    .map((line, i) => {
      let l = line.replace(/\t/g, " ");
      if (i > 0) l = l.trimStart();
      if (i < lines.length - 1) l = l.trimEnd();
      return l;
    })
    .filter(Boolean)
    .join(" ");
}

interface Ctx {
  code: string;
  scope: Scope;
  mode: "html" | "svg";
  warnings: Set<JsxWarning>;
}

function tagName(node: SyntaxNode, code: string): { name: string; component: boolean } | null {
  const open = kids(node).find((k) => k.name === "JSXOpenTag" || k.name === "JSXSelfClosingTag");
  if (!open) return null; // fragment
  const nameNode = kids(open).find((k) => /^JSX(Builtin|Identifier|MemberExpression|NamespacedName)$/.test(k.name));
  if (!nameNode) return null;
  const name = code.slice(nameNode.from, nameNode.to);
  return { name, component: nameNode.name !== "JSXBuiltin" && nameNode.name !== "JSXNamespacedName" };
}

function attributeName(react: string, inSvg: boolean): string {
  if (HTML_NAMES[react]) return HTML_NAMES[react];
  if (/^on[A-Z]/.test(react)) return react.toLowerCase();
  if (react.startsWith("data-") || react.startsWith("aria-") || !/[A-Z]/.test(react)) return react;
  if (inSvg) return SVG_CAMEL.has(react) ? react : kebab(react);
  return react.toLowerCase();
}

/** The code of an event handler as an inline attribute: () => { track("x") } → track("x"). */
function handlerCode(node: SyntaxNode, code: string): string {
  if (node.name === "ArrowFunction" || node.name === "FunctionExpression") {
    const body = kids(node).at(-1)!;
    if (body.name === "Block")
      return code
        .slice(body.from + 1, body.to - 1)
        .trim()
        .replace(/;$/, "");
    return code.slice(body.from, body.to);
  }
  // A function passed by name: onClick={save} → save(event)
  return `${code.slice(node.from, node.to)}(event)`;
}

function attributes(open: SyntaxNode, ctx: Ctx, tag: string, inSvg: boolean, inner: { html?: string }): string[] {
  const out: string[] = [];
  const formField = ["input", "textarea", "select"].includes(tag);
  for (const attr of kids(open)) {
    if (attr.name === "JSXSpreadAttribute") {
      // {...props} on an icon component: the props of whoever uses it.
      if (ctx.mode !== "svg") ctx.warnings.add("spread");
      continue;
    }
    if (attr.name !== "JSXAttribute") continue;
    const [nameNode, , valueNode] = kids(attr);
    const react = ctx.code.slice(nameNode.from, nameNode.to);
    if (react === "key" || react === "ref" || react === "suppressHydrationWarning") continue;
    let name = attributeName(react, inSvg);
    if (formField && react === "defaultValue") name = "value";
    if (formField && react === "defaultChecked") name = "checked";

    if (!valueNode) {
      out.push(name);
      continue;
    }
    if (valueNode.name === "JSXAttributeValue") {
      out.push(`${name}="${escapeAttr(ctx.code.slice(valueNode.from + 1, valueNode.to - 1))}"`);
      continue;
    }
    // {expression}
    const expr = kids(valueNode)[0];
    if (!expr) continue;
    if (/^on[a-z]/.test(name)) {
      out.push(`${name}="${escapeAttr(handlerCode(expr, ctx.code))}"`);
      continue;
    }
    const value = evaluate(expr, ctx.code, ctx.scope);
    if (react === "dangerouslySetInnerHTML") {
      const html =
        value && typeof value === "object" && "__html" in value ? (value as { __html: unknown }).__html : undefined;
      if (typeof html === "string") inner.html = html;
      else ctx.warnings.add("expressions");
      continue;
    }
    if (react === "style" && value && typeof value === "object" && !(value instanceof Dynamic)) {
      const css = objectToStyle(value as Record<string, unknown>);
      if (css) out.push(`style="${escapeAttr(css)}"`);
      continue;
    }
    if (value === true) out.push(name);
    else if (value === false || value === null || value === undefined) continue;
    else {
      if (value instanceof Dynamic) ctx.warnings.add("expressions");
      out.push(`${name}="${escapeAttr(asText(value))}"`);
    }
  }
  return out;
}

type Piece = { text: string } | { lines: string[] };

/** The HTML of a JSX child. Text pieces are inline; elements are blocks of lines. */
function renderChild(node: SyntaxNode, ctx: Ctx, depth: number, inSvg: boolean, raw: boolean): Piece[] {
  const { code } = ctx;
  if (node.name === "JSXText") {
    const text = raw ? code.slice(node.from, node.to) : jsxText(code.slice(node.from, node.to));
    return text ? [{ text }] : [];
  }
  if (node.name === "JSXEscape") {
    const expr = kids(node)[0];
    if (!expr) return [];
    const value = evaluate(expr, code, ctx.scope);
    if (typeof value === "string" && value.startsWith(COMMENT))
      return [{ lines: [`${"  ".repeat(depth)}<!-- ${value.slice(COMMENT.length).trim()} -->`] }];
    if (expr.name === "JSXElement") return renderChild(expr, ctx, depth, inSvg, raw);
    if (typeof value === "string" || typeof value === "number") {
      const text = String(value);
      return [{ text: raw ? text : escapeText(text) }];
    }
    if (value === null || value === undefined || typeof value === "boolean") return [];
    ctx.warnings.add("expressions");
    return [{ text: `{${code.slice(expr.from, expr.to)}}` }];
  }
  if (node.name === "JSXElement") return [{ lines: renderElement(node, ctx, depth, inSvg) }];
  return [];
}

function renderElement(node: SyntaxNode, ctx: Ctx, depth: number, parentSvg: boolean): string[] {
  const { code } = ctx;
  const pad = "  ".repeat(depth);
  const info = tagName(node, code);
  const children = kids(node).filter((k) => !/^JSX(OpenTag|SelfClosingTag|CloseTag|FragmentTag)$/.test(k.name));

  // <>…</>: its children, at the same level.
  if (!info)
    return renderChildren(children, ctx, depth, parentSvg, false).flatMap((p) =>
      "text" in p ? [pad + p.text] : p.lines,
    );

  const tag = info.name;
  if (info.component) ctx.warnings.add("components");
  const inSvg = parentSvg || tag === "svg";
  const open = kids(node).find((k) => k.name === "JSXOpenTag" || k.name === "JSXSelfClosingTag")!;
  const inner: { html?: string } = {};
  let attrs = attributes(open, ctx, tag, inSvg, inner);
  if (tag === "svg" && ctx.mode === "svg" && depth === 0 && !attrs.some((a) => a.startsWith("xmlns=")))
    attrs = ['xmlns="http://www.w3.org/2000/svg"', ...attrs];
  // <textarea defaultValue="…" />: the value is its content in HTML.
  let textareaValue: string | undefined;
  if (tag === "textarea") {
    const at = attrs.findIndex((a) => a.startsWith("value="));
    if (at >= 0) {
      textareaValue = attrs[at].slice(7, -1);
      attrs = attrs.filter((_, i) => i !== at);
    }
  }
  const start = `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}`;
  const raw = tag === "script" || tag === "style" || tag === "pre";

  if (inner.html !== undefined) return [`${pad}${start}>${inner.html}</${tag}>`];
  if (textareaValue !== undefined) return [`${pad}${start}>${textareaValue}</${tag}>`];
  if (children.length === 0) {
    if (VOID.has(tag) && !inSvg) return [`${pad}${start}>`];
    return inSvg ? [`${pad}${start} />`] : [`${pad}${start}></${tag}>`];
  }

  const pieces = renderChildren(children, ctx, depth + 1, inSvg, raw);
  // Any text left is visible, even a lone {" "}: JSX already dropped the whitespace that is not.
  const hasText = pieces.some((p) => "text" in p && p.text);
  // Text mixed with elements keeps its exact spacing on one line: <p>Hi <b>you</b>!</p>.
  if (hasText || raw) {
    const body = pieces.map((p) => ("text" in p ? p.text : p.lines.map((l) => l.trim()).join(""))).join("");
    return [`${pad}${start}>${body}</${tag}>`];
  }
  const lines = pieces.flatMap((p) => ("text" in p ? [] : p.lines));
  if (lines.length === 0) return VOID.has(tag) && !inSvg ? [`${pad}${start}>`] : [`${pad}${start}></${tag}>`];
  return [`${pad}${start}>`, ...lines, `${pad}</${tag}>`];
}

function renderChildren(children: SyntaxNode[], ctx: Ctx, depth: number, inSvg: boolean, raw: boolean): Piece[] {
  return children.flatMap((c) => renderChild(c, ctx, depth, inSvg, raw));
}

/** The outermost JSX element (or the first <svg>), in document order. */
function findRoot(node: SyntaxNode, code: string, svg: boolean): SyntaxNode | null {
  if (node.name === "JSXElement") {
    if (!svg) return node;
    if (tagName(node, code)?.name === "svg") return node;
  }
  for (let c = node.firstChild; c; c = c.nextSibling) {
    const found = findRoot(c, code, svg);
    if (found) return found;
  }
  return null;
}

/** Default values of the props the component destructures: ({ size = 24, title = "Logo" }). */
function propDefaults(root: SyntaxNode, code: string, scope: Scope) {
  for (let n: SyntaxNode | null = root; n; n = n.parent) {
    if (!/^(FunctionDeclaration|FunctionExpression|ArrowFunction)$/.test(n.name)) continue;
    const params = kids(n).find((k) => k.name === "ParamList");
    const pattern = params && kids(params).find((k) => k.name === "ObjectPattern");
    if (!pattern) continue;
    for (const prop of kids(pattern)) {
      const p = kids(prop);
      const eq = p.findIndex((k) => k.name === "Equals");
      if (p[0]?.name === "VariableDefinition" && eq > 0 && !scope.has(code.slice(p[0].from, p[0].to)))
        scope.set(code.slice(p[0].from, p[0].to), evaluate(p[eq + 1], code, scope));
    }
  }
}

export function jsxToHtml(input: string, options: JsxToHtmlOptions = {}): JsxToHtmlResult {
  const mode = options.mode ?? "html";
  if (!input.trim()) return { ok: false, error: "empty" };
  const code = input.replace(/\{\s*\/\*([\s\S]*?)\*\/\s*\}/g, (_, c: string) => `{${JSON.stringify(COMMENT + c)}}`);
  const tree = parseJs(code);
  const root = findRoot(tree.topNode, code, mode === "svg");
  if (!root) return { ok: false, error: mode === "svg" ? "not-svg" : "no-jsx" };
  const scope = collectScope(root, code);
  propDefaults(root, code, scope);
  const ctx: Ctx = { code, scope, mode, warnings: new Set() };
  const lines = renderElement(root, ctx, 0, false);
  return { ok: true, output: lines.join("\n") + "\n", warnings: [...ctx.warnings] };
}
