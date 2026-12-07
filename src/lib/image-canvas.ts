/** Browser-only image helpers (canvas, decoding, encoding). Pure logic lives in lib/utils/image. */

export interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  /** Object URL for <img> previews; revoke it with dispose(). */
  url: string;
  dispose: () => void;
}

/** Decodes a file (PNG, JPEG, WebP, GIF, SVG…) into something drawable. */
export async function loadImage(file: Blob): Promise<LoadedImage> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  // SVGs without width/height decode at 0×0 or 150×150 in some browsers: give them a size.
  const width = img.naturalWidth || 512;
  const height = img.naturalHeight || 512;
  return { source: img, width, height, url, dispose: () => URL.revokeObjectURL(url) };
}

export function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  ctx.imageSmoothingQuality = "high";
  return [canvas, ctx];
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(`Cannot encode ${type}`))), type, quality),
  );
}

/**
 * Draws an emoji as a square PNG data URL with a transparent background, so it can be placed like
 * any logo and looks the same in the downloaded SVG and PNG whatever fonts the viewer has.
 */
export function emojiToDataUrl(emoji: string, size = 256): string {
  const [canvas, ctx] = createCanvas(size, size);
  ctx.font = `${Math.round(size * 0.8)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(emoji);
  // Centre the glyph's real box, not the font's line box (emoji sit high on the baseline).
  const ascent = m.actualBoundingBoxAscent || size * 0.7;
  const descent = m.actualBoundingBoxDescent || size * 0.1;
  ctx.fillText(emoji, size / 2, size / 2 + (ascent - descent) / 2);
  return canvas.toDataURL("image/png");
}
