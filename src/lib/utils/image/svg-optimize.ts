import { optimize, type Config } from "svgo/browser";
import { utf8Length } from "../format/bytes";

export interface SvgOptimizeOptions {
  /** Decimal places kept in coordinates and transforms. */
  precision: number;
  multipass: boolean;
  /** Indent the output instead of minifying it. */
  pretty: boolean;
  /** Keep the viewBox (needed to resize the SVG with CSS). */
  keepViewBox: boolean;
  /** Keep <title> and <desc>, which screen readers use. */
  keepTitle: boolean;
}

export const DEFAULT_SVG_OPTIONS: SvgOptimizeOptions = {
  precision: 2,
  multipass: true,
  pretty: false,
  keepViewBox: true,
  keepTitle: true,
};

export type SvgOptimizeResult =
  | { ok: true; output: string; before: number; after: number; saved: number }
  | { ok: false; error: string; line?: number; column?: number };

export interface SvgOptimizeRequest {
  svg: string;
  options: SvgOptimizeOptions;
}

const MARKUP = new Set(["&", "<", ">", '"', "'"]);

/**
 * Writes numeric character references (&#233; &#x1F600; &#10;) as the characters they stand for.
 * SVGO's parser (sax) counts each one as an entity and gives up after 512 to stop entity bombs, which
 * rejects ordinary files: Inkscape writes a &#10; for every line break. The characters are the same
 * ones the parser would read; markup characters stay escaped and CDATA, being literal, is left alone.
 * Entities declared in a DOCTYPE are still counted, so bombs are still rejected.
 */
export function decodeCharacterReferences(svg: string): string {
  return svg
    .split(/(<!\[CDATA\[[\s\S]*?\]\]>)/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part.replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi, (ref, hex: string | undefined, dec: string | undefined) => {
            const code = hex ? parseInt(hex, 16) : Number(dec);
            const valid =
              code === 0x9 ||
              code === 0xa ||
              code === 0xd ||
              (code >= 0x20 &&
                code <= 0x10ffff &&
                !(code >= 0xd800 && code <= 0xdfff) &&
                code !== 0xfffe &&
                code !== 0xffff);
            if (!valid) return ref;
            const char = String.fromCodePoint(code);
            return MARKUP.has(char) ? ref : char;
          }),
    )
    .join("");
}

export function optimizeSvg({ svg, options }: SvgOptimizeRequest): SvgOptimizeResult {
  if (!/<svg[\s>]/i.test(svg)) return { ok: false, error: "not-svg" };
  // SVGO 4's preset keeps the viewBox and <title>; removing them is opt-in here too.
  // `role` is kept too: without role="img", screen readers may skip an inline SVG.
  const overrides = {
    removeUnknownsAndDefaults: { keepRoleAttr: true },
    ...(options.keepTitle && { removeDesc: false as const }),
  };
  const plugins: Config["plugins"] = [{ name: "preset-default", params: { overrides } }];
  if (!options.keepViewBox) plugins.push("removeViewBox");
  if (!options.keepTitle) plugins.push("removeTitle");
  const config: Config = {
    multipass: options.multipass,
    floatPrecision: options.precision,
    js2svg: options.pretty ? { pretty: true, indent: 2 } : undefined,
    plugins,
  };
  try {
    const output = optimize(decodeCharacterReferences(svg), config).data;
    const before = utf8Length(svg);
    const after = utf8Length(output);
    return { ok: true, output, before, after, saved: before === 0 ? 0 : Math.round((1 - after / before) * 1000) / 10 };
  } catch (e) {
    const err = e as { reason?: string; message?: string; line?: number; column?: number };
    return { ok: false, error: err.reason ?? err.message ?? String(e), line: err.line, column: err.column };
  }
}
