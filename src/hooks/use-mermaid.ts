"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useWorkspace } from "./use-workspace";

type Mermaid = (typeof import("mermaid"))["default"];

let mermaidModule: Promise<Mermaid> | null = null;
/** Mermaid is large: it is downloaded the first time a diagram is rendered. */
const loadMermaid = () => (mermaidModule ??= import("mermaid").then((m) => m.default));

/**
 * Where Mermaid lays out the SVG while measuring it. By default it appends a
 * temporary node to <body>, which stretches the page for a moment and makes it
 * scroll; a fixed, clipped box keeps the layout (needed to measure text)
 * without affecting the document.
 */
function renderSandbox(): HTMLElement {
  const id = "mermaid-sandbox";
  let box = document.getElementById(id);
  if (!box) {
    box = document.createElement("div");
    box.id = id;
    box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:0;overflow:hidden;visibility:hidden";
    document.body.append(box);
  }
  return box;
}

/**
 * The site's theme colors (CSS variables in oklch) as hex, which is all Mermaid's color maths
 * understands: a 1×1 canvas paints each one and reads the pixel back. Null without a canvas.
 */
function siteColors(): Record<string, string> | null {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const styles = getComputedStyle(document.documentElement);
  const hex = (name: string) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = styles.getPropertyValue(name).trim() || "#000";
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  };
  const background = hex("--background");
  const card = hex("--card");
  const surface1 = hex("--surface-1");
  const surface2 = hex("--surface-2");
  const text = hex("--foreground");
  // The same border as the panel that holds the diagram
  const border = hex("--border");
  return {
    background,
    // Boxes: tables, flowchart nodes, actors…
    primaryColor: card,
    mainBkg: card,
    primaryBorderColor: border,
    nodeBorder: border,
    secondaryColor: surface2,
    tertiaryColor: surface1,
    // Text
    primaryTextColor: text,
    secondaryTextColor: text,
    tertiaryTextColor: text,
    textColor: text,
    nodeTextColor: text,
    titleColor: text,
    // Connectors in the same colour as the table borders
    lineColor: border,
    edgeLabelBackground: surface2,
    // ER attribute rows, alternating like the explorer and the cards
    rowOdd: surface1,
    rowEven: card,
    attributeBackgroundColorOdd: surface1,
    attributeBackgroundColorEven: card,
  };
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Bounding box of the numbers in an SVG path, read as x/y pairs. */
function pathBounds(d: string) {
  const n = d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? [];
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

/**
 * Mermaid draws ER tables in a hand-drawn style: every border is stroked twice at 1.3px and each
 * row has its own rectangle, so shared edges look thicker. This redraws them like the panel that
 * holds the diagram: one rounded border and straight row and column lines in its colour, at
 * half its width (0.5px) so the grid stays light.
 */
export function flattenErTables(svg: string, stroke: string, radius: number, labelFill?: string): string {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (doc.querySelector("parsererror")) return svg;
  const make = (tag: string, attrs: Record<string, string | number>) => {
    const el = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  // Inline style, not attributes: Mermaid's stylesheet (`.node rect { fill… }`) beats attributes.
  const line = { style: `fill:none;stroke:${stroke};stroke-width:0.5px` };
  const tables = [...doc.querySelectorAll("g.node")].filter((n) => n.querySelector(":scope > g.outer-path"));
  if (!tables.length) return svg;
  // Thin lines only look even when they sit on the pixel grid: a whole-pixel width keeps the
  // diagram at scale 1 (Mermaid caps it with a fractional max-width), and every line is snapped.
  const root = doc.documentElement;
  const view = root
    .getAttribute("viewBox")
    ?.split(/[\s,]+/)
    .map(Number);
  const [viewX = 0, viewY = 0] = view ?? [];
  if (view?.length === 4) {
    const [, , w, h] = view;
    root.setAttribute("viewBox", `${viewX} ${viewY} ${Math.ceil(w)} ${Math.ceil(h)}`);
    root.setAttribute("style", `max-width: ${Math.ceil(w)}px;`);
  }
  for (const table of tables) {
    const fill = table.querySelector(':scope > g.outer-path > path:not([fill="none"])');
    if (!fill) continue;
    // Where the table's coordinates start in the SVG: the translates of it and its parents
    let offX = -viewX;
    let offY = -viewY;
    for (let el: Element | null = table; el && el !== root; el = el.parentElement) {
      const m = el.getAttribute("transform")?.match(/translate\(\s*(-?[\d.e-]+)[\s,]+(-?[\d.e-]+)/);
      if (m) {
        offX += Number(m[1]);
        offY += Number(m[2]);
      }
    }
    // The middle of the pixel each line falls in
    const snapX = (x: number) => Math.floor(x + offX) + 0.5 - offX;
    const snapY = (y: number) => Math.floor(y + offY) + 0.5 - offY;
    const raw = pathBounds(fill.getAttribute("d") ?? "");
    const box = { x1: snapX(raw.x1), y1: snapY(raw.y1), x2: snapX(raw.x2), y2: snapY(raw.y2) };
    const shape = { x: box.x1, y: box.y1, width: box.x2 - box.x1, height: box.y2 - box.y1, rx: radius, ry: radius };
    // The hand-drawn outlines go; the fills stay, clipped to the rounded shape.
    table
      .querySelectorAll(':scope > g.outer-path > path[fill="none"], :scope > [class*="row-rect"] > path[fill="none"]')
      .forEach((p) => p.remove());
    const clipId = `${table.id || "er-table"}-clip`;
    const clip = make("clipPath", { id: clipId });
    clip.append(make("rect", shape));
    table.prepend(clip);
    table
      .querySelectorAll(':scope > g.outer-path, :scope > [class*="row-rect"]')
      .forEach((g) => g.setAttribute("clip-path", `url(#${clipId})`));
    // A line above every row (the first one closes the header)
    table.querySelectorAll(':scope > [class*="row-rect"] > path').forEach((p) => {
      const y = snapY(pathBounds(p.getAttribute("d") ?? "").y1);
      if (y > box.y1) p.parentElement?.append(make("path", { ...line, d: `M${box.x1} ${y}H${box.x2}` }));
    });
    // Column dividers as single straight lines
    table.querySelectorAll(":scope > g.divider").forEach((g) => {
      const paths = [...g.querySelectorAll("path")];
      if (!paths.length) return;
      const b = pathBounds(paths.map((p) => p.getAttribute("d") ?? "").join(" "));
      paths.forEach((p) => p.remove());
      const vertical = b.x2 - b.x1 < b.y2 - b.y1;
      const d = vertical
        ? `M${snapX((b.x1 + b.x2) / 2)} ${Math.max(box.y1, snapY(b.y1))}V${Math.min(box.y2, snapY(b.y2))}`
        : `M${Math.max(box.x1, snapX(b.x1))} ${snapY((b.y1 + b.y2) / 2)}H${Math.min(box.x2, snapX(b.x2))}`;
      g.append(make("path", { ...line, d }));
    });
    table.append(make("rect", { ...shape, ...line }));
  }
  // Relationship labels on the table colour instead of the page background
  if (labelFill) {
    doc
      .querySelectorAll(".edgeLabel rect.background")
      .forEach((r) => r.setAttribute("style", `stroke:none;fill:${labelFill}`));
  }
  return new XMLSerializer().serializeToString(doc.documentElement);
}

/**
 * Renders Mermaid code to an SVG string in the site's colors, light or dark. Keeps the
 * last good SVG while the code has an error, so the preview does not flash.
 */
export function useMermaid(code: string): { svg: string; error: string | null } {
  const { theme } = useWorkspace();
  const [state, setState] = useState<{ svg: string; error: string | null }>({ svg: "", error: null });
  const renderId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const counter = useRef(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const mermaid = await loadMermaid();
      const colors = siteColors();
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        // The site palette when it can be read; Mermaid's own light and dark themes otherwise.
        ...(colors
          ? {
              theme: "base" as const,
              // Flat boxes like the rest of the site: 1px solid borders, no shadow and no gradient
              // (Mermaid's default "neo" look adds both).
              themeVariables: {
                darkMode: theme === "dark",
                ...colors,
                dropShadow: "",
                useGradient: false,
                strokeWidth: 1,
              },
            }
          : { theme: theme === "dark" ? ("dark" as const) : ("default" as const) }),
        // The resolved font names, not var(): a downloaded SVG has no CSS variables and would
        // drop the whole declaration (falling back to a serif font).
        fontFamily: [
          getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim(),
          'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        ]
          .filter(Boolean)
          .join(", "),
        // Plain SVG text (no foreignObject) so PNG export works everywhere.
        htmlLabels: false,
        flowchart: { htmlLabels: false },
      });
      if (!code.trim()) {
        if (!cancelled) setState({ svg: "", error: null });
        return;
      }
      try {
        await mermaid.parse(code);
        const rendered = await mermaid.render(`mmd-${renderId}-${++counter.current}`, code, renderSandbox());
        // Tables with the panel's corner radius (`--radius`, in rem)
        const root = getComputedStyle(document.documentElement);
        const radius = (parseFloat(root.getPropertyValue("--radius")) || 0.5) * (parseFloat(root.fontSize) || 16);
        const svg = colors
          ? flattenErTables(rendered.svg, colors.nodeBorder, radius, theme === "dark" ? colors.mainBkg : undefined)
          : rendered.svg;
        if (!cancelled) setState({ svg, error: null });
      } catch (e) {
        if (!cancelled) setState((s) => ({ svg: s.svg, error: e instanceof Error ? e.message : String(e) }));
        // Mermaid can leave a temporary error node in <body>.
        document.querySelectorAll(`[id^="dmmd-${renderId}"]`).forEach((n) => n.remove());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, theme, renderId]);

  return state;
}
