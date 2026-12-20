import { z } from "zod";
import { bezierToCss, parseBezier } from "@/lib/utils/css/bezier";
import { buildClamp } from "@/lib/utils/css/clamp";
import { colorScale as buildScale, contrastReport, convertColor, exportScale, parseColor } from "@/lib/utils/css/color";
import { gradientToCss, parseGradient } from "@/lib/utils/css/gradient";
import { parseBoxShadow, shadowToCss } from "@/lib/utils/css/shadow";
import { exportTypeScale, typeScale as buildTypeScale } from "@/lib/utils/css/type-scale";
import { convertCss } from "@/lib/utils/css/units";
import { defineTool, text, type McpTool } from "../define";

const viewports = {
  min_viewport: z.number().min(1).max(10_000).optional().describe("Viewport of the minimum size, px (default 360)."),
  max_viewport: z.number().min(1).max(10_000).optional().describe("Viewport of the maximum size, px (default 1280)."),
};
const color = z.string().min(1).max(100).describe("Any CSS color: hex, rgb(), hsl(), oklch() or a name.");

export const cssClamp = defineTool({
  description: "Calculate a fluid clamp() value between two sizes and two viewports.",
  input: {
    min_size: z.number().min(0).max(10_000).describe("Minimum size, in px."),
    max_size: z.number().min(0).max(10_000).describe("Maximum size, in px."),
    property: z.string().max(60).optional().describe("CSS property (default font-size)."),
    ...viewports,
  },
  run({ min_size: minSize, max_size: maxSize, property = "font-size", ...v }, { page }) {
    const input = {
      minSize,
      maxSize,
      minViewport: v.min_viewport ?? 360,
      maxViewport: v.max_viewport ?? 1280,
      rootFontSize: 16,
    };
    const link = { state: { property, ...input } };
    const r = buildClamp(input);
    if (!r.ok) return { valid: false, lines: [page(`errors.${r.error}`)], link };
    return { valid: true, code: [{ lang: "css", text: `${property}: ${r.result.css};` }], link };
  },
});

export const typeScale = defineTool({
  description: "Generate a fluid type scale: one clamp() per step, as CSS variables or a Tailwind theme.",
  input: {
    min_base: z.number().min(1).max(200).optional().describe("Base size on small screens, px (default 16)."),
    max_base: z.number().min(1).max(200).optional().describe("Base size on large screens, px (default 18)."),
    min_ratio: z.number().min(1).max(3).optional().describe("Ratio on small screens (default 1.2)."),
    max_ratio: z.number().min(1).max(3).optional().describe("Ratio on large screens (default 1.25)."),
    ...viewports,
    format: z.enum(["css", "tailwind4", "tailwind3"]).optional().describe("Default: css."),
  },
  run({ format = "css", ...a }, { page }) {
    const input = {
      minBase: a.min_base ?? 16,
      maxBase: a.max_base ?? 18,
      minRatio: a.min_ratio ?? 1.2,
      maxRatio: a.max_ratio ?? 1.25,
      minViewport: a.min_viewport ?? 360,
      maxViewport: a.max_viewport ?? 1280,
      rootFontSize: 16,
      stepsDown: 2,
      stepsUp: 5,
    };
    const link = { input, format };
    const r = buildTypeScale(input);
    if (!r.ok) return { valid: false, lines: [page(`errors.${r.error}`)], link };
    return { valid: true, code: [{ lang: "css", text: exportTypeScale(r.steps, format) }], link };
  },
});

const unit = z.enum(["px", "rem", "em"]);

export const pxRem = defineTool({
  description: "Convert the lengths of a CSS code between px, rem and em.",
  input: {
    css: text("CSS code, or values such as 24px."),
    from: unit.optional().describe("Default: px."),
    to: unit.optional().describe("Default: rem."),
    base: z.number().min(1).max(100).optional().describe("Root font size in px (default 16)."),
  },
  run({ css, from = "px", to = "rem", base = 16 }, { t }) {
    const { output, count } = convertCss(css, from, to, { base });
    return {
      lines: [t("converted", { count })],
      code: [{ lang: "css", text: output }],
      link: { main: css, from, to, base },
    };
  },
});

/** Visual editors of one CSS value: they validate it, return it normalized and open with it. */
const cssValue = (description: string, example: string, normalize: (css: string) => string | null): McpTool =>
  defineTool({
    description,
    input: { css: z.string().min(1).max(5000).describe(`The CSS value, such as ${example}.`) },
    run({ css }, { t }) {
      const value = normalize(css);
      if (value === null) return { valid: false, lines: [t("notCssValue")], link: {} };
      return { valid: true, code: [{ lang: "css", text: value }], link: { main: css } };
    },
  });

export const boxShadow = cssValue(
  "Validate a box-shadow and open it in the visual editor, layer by layer.",
  "0 4px 12px rgb(0 0 0 / 0.15)",
  (css) => {
    const layers = parseBoxShadow(css);
    return layers && shadowToCss(layers);
  },
);

export const cubicBezier = cssValue(
  "Validate a cubic-bezier() timing function and open it in the curve editor.",
  "cubic-bezier(0.4, 0, 0.2, 1)",
  (css) => {
    const r = parseBezier(css);
    return r.ok ? bezierToCss(r.bezier) : null;
  },
);

export const gradient = cssValue(
  "Validate a CSS gradient (linear, radial or conic) and open it in the visual editor.",
  "linear-gradient(90deg, #f00 0%, #00f 100%)",
  (css) => {
    const g = parseGradient(css);
    return g && gradientToCss(g);
  },
);

export const colorConverter = defineTool({
  description: "Convert a color to hex, RGB, HSL and OKLCH, with its name or the closest one.",
  input: { color },
  run({ color: main }, { page }) {
    const r = convertColor(main);
    if (!r.ok) return { valid: false, lines: [page("invalid")], link: { main } };
    return { valid: true, code: [{ lang: "json", text: JSON.stringify(r.formats, null, 2) }], link: { main } };
  },
});

export const colorScale = defineTool({
  description: "Generate a color scale from 50 to 950 from one color, as CSS variables, SCSS or a Tailwind theme.",
  input: {
    color,
    name: z.string().min(1).max(60).optional().describe("Name of the scale (default brand)."),
    format: z.enum(["css", "tailwind4", "tailwind3", "scss"]).optional().describe("Default: tailwind4."),
    space: z.enum(["oklch", "hex"]).optional().describe("Format of the colors (default oklch)."),
  },
  run({ color: main, name = "brand", format = "tailwind4", space = "oklch" }, { page }) {
    const link = { main, name, format, space };
    const parsed = parseColor(main);
    if (!parsed) return { valid: false, lines: [page("invalid")], link };
    const output = exportScale(name, buildScale(parsed), format, space);
    return { valid: true, code: [{ lang: format === "scss" ? "scss" : "css", text: output }], link };
  },
});

export const contrast = defineTool({
  description: "Check the contrast between a text color and its background against WCAG AA and AAA.",
  input: { foreground: color, background: color },
  run({ foreground: main, background: bg }, { t, page }) {
    const link = { main, bg };
    const a = parseColor(main);
    const b = parseColor(bg);
    if (!a || !b) return { valid: false, lines: [`${a ? "background" : "foreground"}: ${t("notCssValue")}`], link };
    const { ratio, normal, large } = contrastReport(a, b);
    const pass = (ok: boolean) => t(ok ? "pass" : "fail");
    return {
      lines: [
        t("contrastRatio", { ratio: ratio.toFixed(2) }),
        `${page("normalAA")}: ${pass(normal.AA)}`,
        `${page("normalAAA")}: ${pass(normal.AAA)}`,
        `${page("largeAA")}: ${pass(large.AA)}`,
        `${page("largeAAA")}: ${pass(large.AAA)}`,
      ],
      link,
    };
  },
});
