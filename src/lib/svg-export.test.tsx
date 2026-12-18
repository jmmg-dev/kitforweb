import { afterEach, describe, expect, it, vi } from "vitest";
import { embedFont } from "./svg-export";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><text>Hi</text></svg>';

/** A page stylesheet with an @font-face for `family` whose file is `url`. */
function addFontFace(family: string, url: string) {
  const style = document.createElement("style");
  style.textContent = `@font-face { font-family: "${family}"; src: url(${url}) format("woff2"); }`;
  document.head.append(style);
  return style;
}

describe("embedFont", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.head.querySelectorAll("style").forEach((s) => s.remove());
  });

  it("inlines the page's font files into the SVG, once per family", async () => {
    addFontFace("Geist", "/fonts/geist.woff2");
    addFontFace("Other", "/fonts/other.woff2");
    const fetchFont = vi.fn(async () => new Response("font", { headers: { "content-type": "font/woff2" } }));
    vi.stubGlobal("fetch", fetchFont);
    const out = await embedFont(SVG, "Geist");
    expect(out).toContain("<style");
    expect(out).toContain("@font-face");
    expect(out).toContain("data:font/woff2;base64,");
    expect(out).not.toContain("/fonts/geist.woff2");
    expect(out).toContain("<text>Hi</text>");
    // Only the requested family, and the file is fetched once
    expect(fetchFont).toHaveBeenCalledTimes(1);
    await embedFont(SVG, "Geist");
    expect(fetchFont).toHaveBeenCalledTimes(1);
  });

  it("returns the SVG unchanged when the font is missing, cannot be fetched or the SVG is broken", async () => {
    expect(await embedFont(SVG, "Missing")).toBe(SVG);

    addFontFace("Broken", "/fonts/broken.woff2");
    const fetchFont = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetchFont);
    expect(await embedFont(SVG, "Broken")).toBe(SVG);
    // A failure is not cached: the next download tries again
    expect(await embedFont(SVG, "Broken")).toBe(SVG);
    expect(fetchFont).toHaveBeenCalledTimes(2);

    addFontFace("Inline", "data:font/woff2;base64,AAAA");
    expect(await embedFont("<svg><g>", "Inline")).toBe("<svg><g>");
    expect(await embedFont(SVG, "Inline")).toContain("data:font/woff2;base64,AAAA");
  });
});
