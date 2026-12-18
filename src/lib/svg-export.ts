const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const fontCss = new Map<string, Promise<string>>();

/**
 * The page's @font-face rules for `family` with their files inlined as data URLs, so a
 * downloaded SVG shows the same font without the site (an SVG cannot load the page's fonts).
 */
function inlineFontFaces(family: string): Promise<string> {
  const cached = fontCss.get(family);
  if (cached) return cached;
  const css = (async () => {
    const faces: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue; // cross-origin stylesheet
      }
      for (const rule of Array.from(rules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        if (rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim() !== family) continue;
        let text = rule.cssText;
        for (const [, url] of text.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
          if (url.startsWith("data:")) continue;
          const res = await fetch(new URL(url, sheet.href ?? location.href));
          if (!res.ok) throw new Error(`Font ${url}: ${res.status}`);
          text = text.replace(url, await blobToDataUrl(await res.blob()));
        }
        faces.push(text);
      }
    }
    return faces.join("\n");
  })();
  // A failure is not cached: the next download tries again.
  css.catch(() => fontCss.delete(family));
  fontCss.set(family, css);
  return css;
}

/** Adds the page's `family` font to an SVG string; returns it unchanged if that fails. */
export async function embedFont(svg: string, family = "Geist"): Promise<string> {
  try {
    const css = await inlineFontFaces(family);
    if (!css) return svg;
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    if (doc.querySelector("parsererror")) return svg;
    const style = doc.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = css;
    doc.documentElement.prepend(style);
    return new XMLSerializer().serializeToString(doc.documentElement);
  } catch {
    return svg;
  }
}

/** Rasterises an SVG string to a PNG Blob at `scale` × its viewBox size. */
export async function svgToPng(svg: string, scale = 2): Promise<Blob> {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const el = doc.documentElement;
  const box = el
    .getAttribute("viewBox")
    ?.split(/[\s,]+/)
    .map(Number);
  const width = box?.[2] ?? (Number(el.getAttribute("width")) || 800);
  const height = box?.[3] ?? (Number(el.getAttribute("height")) || 600);
  el.setAttribute("width", String(width));
  el.setAttribute("height", String(height));
  const data = new XMLSerializer().serializeToString(el);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png"),
  );
}
