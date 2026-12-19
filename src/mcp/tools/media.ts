import { z } from "zod";
import { qrMatrix } from "@/lib/utils/image/qr";
import { optimizeSvg } from "@/lib/utils/image/svg-optimize";
import { extractHeadings, insertTableOfContents, markdownStats } from "@/lib/utils/text/markdown";
import { defineTool, flag, onPage, text } from "../define";

const color = (description: string) =>
  z
    .string()
    .regex(/^#[0-9a-f]{6}$/i, "Expected #rrggbb")
    .optional()
    .describe(description);

export const svgOptimize = defineTool({
  description: "Optimize an SVG with SVGO. Returns the resulting SVG and how many bytes it saves.",
  input: {
    svg: text("The SVG code."),
    precision: z.number().int().min(0).max(8).optional().describe("Decimals of the coordinates (default 2)."),
    pretty: flag("Indent the result."),
    keep_view_box: flag("Keep the viewBox (default true)."),
    keep_title: flag("Keep the title, read by screen readers (default true)."),
  },
  run({ svg, precision = 2, pretty = false, ...keep }, context) {
    const options = {
      precision,
      multipass: true,
      pretty,
      keepViewBox: keep.keep_view_box ?? true,
      keepTitle: keep.keep_title ?? true,
    };
    const link = { main: svg, options };
    const r = optimizeSvg({ svg, options });
    if (!r.ok) return { valid: false, lines: [context.error(r)], link };
    return {
      valid: true,
      lines: [`${r.before} → ${r.after} bytes`],
      code: [{ lang: "svg", text: r.output }],
      link,
    };
  },
});

/** Images do not fit in a URL: the user opens the file on the page. */
const OPEN_FILE = "Images do not travel in the link: the user opens the file on the page, where it is converted.";

export const favicon = defineTool({
  description:
    "Get the page that generates every favicon size, the .ico file and the web manifest from an image. The user opens the image on the page.",
  input: {},
  run: () => onPage(OPEN_FILE),
});

export const webp = defineTool({
  description: "Get the page that converts PNG and JPEG images to WebP. The user opens the image on the page.",
  input: {},
  run: () => onPage(OPEN_FILE),
});

export const qr = defineTool({
  description:
    "Create a QR code for a text or URL, a Wi-Fi network or a contact. The page shows it and downloads it as SVG or PNG. Never ask for the Wi-Fi password: the user writes it on the page.",
  input: {
    content: text("Text or URL of the code. Leave it out for a Wi-Fi network or a contact.").optional(),
    wifi: z
      .object({
        ssid: z.string().max(100).describe("Name of the network."),
        encryption: z.enum(["WPA", "WEP", "nopass"]).optional().describe("Default: WPA."),
        hidden: z.boolean().optional(),
      })
      .optional(),
    contact: z
      .object({
        first_name: z.string().max(100).optional(),
        last_name: z.string().max(100).optional(),
        phone: z.string().max(50).optional(),
        email: z.string().max(200).optional(),
        organization: z.string().max(200).optional(),
        url: z.string().max(500).optional(),
      })
      .optional(),
    foreground: color("Color of the modules, #rrggbb (default #0f172a)."),
    background: color("Background color, #rrggbb (default #ffffff)."),
    error_correction: z.enum(["L", "M", "Q", "H"]).optional().describe("Default: M. H to add a logo on the page."),
  },
  run({ content = "", wifi, contact, foreground: fg = "#0f172a", background: bg = "#ffffff", ...rest }) {
    const level = rest.error_correction ?? "M";
    const style = { fg, bg, level };
    if (wifi) {
      const { ssid, encryption = "WPA", hidden = false } = wifi;
      const link = { mode: "wifi", wifi: { ssid, encryption, hidden, password: "" }, ...style };
      const next = encryption === "nopass" ? [] : ["The user writes the password on the page, not here."];
      return { lines: ["The page opens with the network filled in.", ...next], link };
    }
    if (contact) {
      const data = {
        firstName: contact.first_name ?? "",
        lastName: contact.last_name ?? "",
        phone: contact.phone ?? "",
        email: contact.email ?? "",
        org: contact.organization ?? "",
        url: contact.url ?? "",
      };
      return {
        lines: ["The page shows the QR code of the contact."],
        link: { mode: "contact", contact: data, ...style },
      };
    }
    const link = { main: content, mode: "text", ...style };
    const r = qrMatrix(content, level);
    if (!r.ok) {
      const error = r.error === "empty" ? "There is nothing to encode." : "The content does not fit in a QR code.";
      return { valid: false, lines: [error], link };
    }
    return { valid: true, lines: [`QR version ${r.qr.version}, ${r.qr.size}×${r.qr.size} modules.`], link };
  },
});

export const markdown = defineTool({
  description:
    "Preview Markdown (GitHub flavored) and get its outline and statistics, optionally with a table of contents inserted at the start.",
  input: { markdown: text("The document."), table_of_contents: flag("Insert an index at the start.") },
  run({ markdown: source, table_of_contents: withIndex = false }) {
    const main = withIndex ? insertTableOfContents(source) : source;
    const { words, lines, readingMinutes } = markdownStats(source);
    const outline = extractHeadings(source).map((h) => `${"  ".repeat(h.depth - 1)}- ${h.text}`);
    return {
      lines: [`${words} words, ${lines} lines, ${readingMinutes} min read`, ...outline],
      code: withIndex ? [{ lang: "markdown", text: main }] : [],
      link: { main },
    };
  },
});

type Purifier = { addHook?: unknown; sanitize?: unknown };

/** Mermaid sanitizes texts while it parses. Without a DOM, DOMPurify is an empty shell: nothing is rendered here. */
async function parseMermaid(code: string): Promise<string> {
  const purifier = (await import("dompurify")).default as unknown as Purifier;
  purifier.addHook ??= () => {};
  purifier.sanitize ??= String;
  const { default: mermaid } = await import("mermaid");
  return (await mermaid.parse(code)).diagramType;
}

export const mermaid = defineTool({
  description:
    "Validate a Mermaid diagram of any type (flowchart, sequence, gantt, er, class, state…) and open it in the live editor, which exports it as SVG or PNG. Call it with every Mermaid diagram you write.",
  input: { code: text("The Mermaid code, without the Markdown fence.") },
  async run({ code }) {
    const link = { main: code };
    try {
      return { valid: true, lines: [`Diagram type: ${await parseMermaid(code)}`], link };
    } catch (e) {
      return { valid: false, code: [{ lang: "text", text: e instanceof Error ? e.message : String(e) }], link };
    }
  },
});
