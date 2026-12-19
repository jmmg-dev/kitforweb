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
  const paint = (name: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#000";
    ctx.fillStyle = styles.getPropertyValue(name).trim() || "#000";
    ctx.fillRect(0, 0, 1, 1);
  };
  /** A theme color; with `alpha`, a tint of it over the card color. */
  const hex = (name: string, alpha = 1) => {
    ctx.clearRect(0, 0, 1, 1);
    if (alpha < 1) paint("--card", 1);
    paint(name, alpha);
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
  // Pie slices, mindmap branches…: the chart colors as tints the text color reads on, and
  // lighter ones when they run out. 12 is how many Mermaid uses.
  const series = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5", "--muted-foreground"];
  const palette: Record<string, string> = {};
  for (let i = 0; i < 12; i++) {
    const name = series[i % series.length];
    const tint = hex(name, i < series.length ? 0.4 : 0.2);
    palette[`pie${i + 1}`] = tint;
    palette[`cScale${i}`] = tint;
    palette[`cScaleLabel${i}`] = text;
    // The line under each mindmap node
    palette[`cScaleInv${i}`] = hex(name, 0.7);
    if (i < 8) {
      // Git branches; the first one is also the center of a mindmap
      palette[`git${i}`] = tint;
      palette[`gitBranchLabel${i}`] = text;
      // Sections and people of a user journey
      palette[`fillType${i}`] = tint;
      palette[`actor${i}`] = hex(name, i < series.length ? 1 : 0.6);
    }
  }
  return {
    ...palette,
    pieOpacity: "1",
    pieSectionTextSize: "14px",
    pieStrokeColor: background,
    pieOuterStrokeColor: border,
    pieOuterStrokeWidth: "1px",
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
    // Step numbers of sequence diagrams, over a circle in the text colour
    sequenceNumberColor: background,
    noteBkgColor: hex("--muted-foreground", 0.2),
    noteBorderColor: hex("--muted-foreground", 0.5),
    noteTextColor: text,
    edgeLabelBackground: surface2,
    // ER attribute rows, alternating like the explorer and the cards
    rowOdd: surface1,
    rowEven: card,
    attributeBackgroundColorOdd: surface1,
    attributeBackgroundColorEven: card,
    // Gantt: tinted bars, so the same text color reads on all of them
    taskBkgColor: hex("--muted-foreground", 0.2),
    taskBorderColor: hex("--muted-foreground", 0.5),
    doneTaskBkgColor: hex("--success", 0.25),
    doneTaskBorderColor: hex("--success", 0.6),
    activeTaskBkgColor: hex("--primary", 0.25),
    activeTaskBorderColor: hex("--primary", 0.6),
    critBkgColor: hex("--destructive", 0.25),
    critBorderColor: hex("--destructive", 0.6),
    taskTextClickableColor: hex("--accent-text"),
    // Section bands (Mermaid draws them at 20% opacity), grid and marker lines
    sectionBkgColor: border,
    sectionBkgColor2: border,
    altSectionBkgColor: hex("--muted-foreground", 0.5),
    excludeBkgColor: surface1,
    gridColor: border,
    todayLineColor: hex("--destructive"),
    vertLineColor: hex("--primary"),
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
  // Flowchart shapes have an outer path too, and a box over them would look like a second border:
  // only what is drawn as a table counts (with rows or dividers).
  const tables = [...doc.querySelectorAll("g.node")].filter(
    (n) =>
      n.querySelector(":scope > g.outer-path") && n.querySelector(':scope > [class*="row-rect"], :scope > g.divider'),
  );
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
 * Mermaid leaves three loose ends in state diagrams: the body of a state with states inside ends
 * 4px above its border (a double line), the title of those states sits too high, and the text of
 * a short state is not centered in its box.
 */
export function tidyStates(svg: string, stroke: string): string {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (doc.querySelector("parsererror")) return svg;
  const states = [...doc.querySelectorAll("g.node.statediagram-state")];
  if (!states.length) return svg;
  for (const state of states) {
    const label = state.querySelector(":scope > rect.label-container ~ g.label");
    const y = label?.getAttribute("transform")?.match(/translate\([^,\s]+[,\s]+([^)\s]+)/)?.[1];
    if (!label || y === undefined) continue;
    // The box is centered on 0, so the text only needs to be anchored there
    label.setAttribute("transform", `translate(0, ${y})`);
    label.querySelectorAll("text").forEach((t) => t.setAttribute("style", "text-anchor:middle"));
  }
  for (const group of doc.querySelectorAll("g.statediagram-cluster")) {
    const outer = group.querySelector(":scope > g > rect.outer");
    const inner = group.querySelector(":scope > rect.inner");
    if (!outer || !inner) continue;
    const [x, y, w, h] = ["x", "y", "width", "height"].map((a) => Number(outer.getAttribute(a)));
    const bodyY = Number(inner.getAttribute("y"));
    // The body reaches the bottom, with the border's rounded corners, and only fills
    const r = 5;
    const body = doc.createElementNS(SVG_NS, "path");
    body.setAttribute("class", "inner");
    body.setAttribute(
      "d",
      `M${x} ${bodyY}H${x + w}V${y + h - r}a${r} ${r} 0 0 1 -${r} ${r}H${x + r}a${r} ${r} 0 0 1 -${r} -${r}Z`,
    );
    body.setAttribute("style", "stroke:none");
    inner.replaceWith(body);
    // The line under the title, and the border again on top of the body
    const line = doc.createElementNS(SVG_NS, "path");
    line.setAttribute("d", `M${x} ${bodyY}H${x + w}`);
    line.setAttribute("style", `fill:none;stroke:${stroke};stroke-width:1px`);
    const border = outer.cloneNode() as Element;
    border.setAttribute("style", "fill:none");
    body.after(line, border);
    // The baseline falls 16px below the label's origin and half a capital letter is 5.6px
    const label = group.querySelector(":scope > g.cluster-label");
    const labelX = label?.getAttribute("transform")?.match(/translate\(([^,\s)]+)/)?.[1];
    if (labelX) label?.setAttribute("transform", `translate(${labelX}, ${(y + bodyY) / 2 + 5.6 - 16})`);
  }
  return new XMLSerializer().serializeToString(doc.documentElement);
}

/**
 * The percentages of thin pie slices are wider than the slice and overlap the next ones: these
 * are turned to read along the slice, where only their height has to fit.
 */
export function tidyPie(svg: string): string {
  if (!svg.includes("pieCircle")) return svg;
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (doc.querySelector("parsererror")) return svg;
  doc.querySelectorAll("text.slice").forEach((label) => {
    const at = label.getAttribute("transform")?.match(/translate\(([^,\s]+)[,\s]+([^)\s]+)\)/);
    if (!at) return;
    const [x, y] = [Number(at[1]), Number(at[2])];
    // Centered on its point, whichever way it is turned
    label.setAttribute("dy", "0.35em");
    const percent = parseFloat(label.textContent ?? "");
    if (percent > 3) return;
    // A 1% slice is 10px wide there: smaller digits, or they touch the next ones
    if (percent < 2) label.setAttribute("style", "text-anchor:middle;font-size:10px");
    // On the left half, turned the other way so it is never upside down
    const angle = (Math.atan2(y, x) * 180) / Math.PI + (x < 0 ? 180 : 0);
    label.setAttribute("transform", `translate(${x},${y}) rotate(${angle.toFixed(1)})`);
  });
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
      // The resolved font names, not var(): a downloaded SVG has no CSS variables and would
      // drop the whole declaration (falling back to a serif font).
      const fontFamily = [
        getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim(),
        'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      ]
        .filter(Boolean)
        .join(", ");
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
                // Bars and lines of an XY chart, in order: amber second, as a line it stands out over the bars
                xyChart: { plotColorPalette: [0, 3, 1, 2, 4, 5].map((i) => colors[`cScaleInv${i}`]).join(",") },
                dropShadow: "",
                useGradient: false,
                strokeWidth: 1,
              },
              // Sequence diagrams set their shadow as an SVG attribute, which `dropShadow` does not reach
              // and Gantt charts fix the bar borders at 2px and the grid lines in the text color.
              // Shapes drawn as paths (pills, flags…) get 1.3px borders instead of 1px
              themeCSS: `[filter*="drop-shadow"] { filter: none; }
                rect.task, .outer-path > path[fill="none"] { stroke-width: 1px; }
                .grid .tick line { stroke: ${colors.gridColor}; }
                .grid .tick text { stroke: none; }`,
            }
          : { theme: theme === "dark" ? ("dark" as const) : ("default" as const) }),
        fontFamily,
        // Plain SVG text (no foreignObject) so PNG export works everywhere.
        htmlLabels: false,
        flowchart: { htmlLabels: false },
        // Percentages near the edge, where the slices are wider
        pie: { textPosition: 0.85 },
        // Trebuchet by default
        journey: { titleFontFamily: fontFamily },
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
          ? flattenErTables(
              tidyStates(tidyPie(rendered.svg), colors.nodeBorder),
              colors.nodeBorder,
              radius,
              theme === "dark" ? colors.mainBkg : undefined,
            )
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
