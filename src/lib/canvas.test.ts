// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const load = async () => {
  vi.resetModules();
  return { ...(await import("./image-canvas")), ...(await import("./svg-export")) };
};

/** A 2D context with the calls the helpers make. */
const context = () => ({ scale: vi.fn(), drawImage: vi.fn(), imageSmoothingQuality: "" });

function stubCanvas({ ctx = context() as unknown, blobType = "image/png" as string | null } = {}) {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (cb, type) {
    cb(blobType === null ? null : new Blob(["x"], { type: blobType === "same" ? type : blobType }));
  });
  return ctx;
}

function stubImage({ fails = false, width = 0, height = 0 } = {}) {
  // jsdom has no HTMLImageElement.decode.
  HTMLImageElement.prototype.decode = () => (fails ? Promise.reject(new Error("bad image")) : Promise.resolve());
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(height);
}

afterEach(() => vi.restoreAllMocks());

describe("image-canvas", () => {
  it("loads images, sizing SVGs without dimensions", async () => {
    URL.createObjectURL = vi.fn(() => "blob:img");
    URL.revokeObjectURL = vi.fn();
    const { loadImage } = await load();
    stubImage({ width: 0 });
    const img = await loadImage(new Blob());
    expect([img.width, img.height, img.url]).toEqual([512, 512, "blob:img"]);
    img.dispose();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:img");
    vi.restoreAllMocks();
    stubImage({ width: 10, height: 20 });
    const sized = await loadImage(new Blob());
    expect([sized.width, sized.height]).toEqual([10, 20]);
  });

  it("revokes the URL of an image that cannot be decoded", async () => {
    URL.createObjectURL = vi.fn(() => "blob:bad");
    URL.revokeObjectURL = vi.fn();
    const { loadImage } = await load();
    stubImage({ fails: true });
    await expect(loadImage(new Blob())).rejects.toThrow("bad image");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:bad");
  });

  it("creates canvases and encodes them", async () => {
    const { createCanvas, canvasToBlob } = await load();
    const ctx = stubCanvas();
    const [canvas, c] = createCanvas(3, 4);
    expect([canvas.width, canvas.height, c]).toEqual([3, 4, ctx]);
    expect((await canvasToBlob(canvas, "image/png")).type).toBe("image/png");
    vi.restoreAllMocks();
    stubCanvas({ blobType: null });
    await expect(canvasToBlob(canvas, "image/webp")).rejects.toThrow("Cannot encode image/webp");
    vi.restoreAllMocks();
    stubCanvas({ ctx: null });
    expect(() => createCanvas(1, 1)).toThrow("Canvas 2D is not available");
  });
});

describe("emojiToDataUrl", () => {
  it("draws the emoji centred on its real box, as a PNG data URL", async () => {
    const { emojiToDataUrl } = await load();
    const ctx = {
      ...context(),
      font: "",
      textAlign: "",
      textBaseline: "",
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ actualBoundingBoxAscent: 180, actualBoundingBoxDescent: 20 })),
    };
    stubCanvas({ ctx });
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AAA");
    expect(emojiToDataUrl("🍕")).toBe("data:image/png;base64,AAA");
    expect(ctx.font).toMatch(/^205px .*Segoe UI Emoji/);
    expect(ctx.fillText).toHaveBeenCalledWith("🍕", 128, 128 + 80);

    // Without glyph metrics it falls back to typical emoji proportions.
    ctx.measureText.mockReturnValue({ actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 });
    emojiToDataUrl("🍕", 100);
    expect(ctx.fillText).toHaveBeenLastCalledWith("🍕", 50, 50 + 30);
  });
});

describe("svgToPng", () => {
  it("draws the SVG at its viewBox size times the scale", async () => {
    const { svgToPng } = await load();
    stubImage();
    const ctx = stubCanvas() as ReturnType<typeof context>;
    const png = await svgToPng('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 20"/>', 3);
    expect(png.type).toBe("image/png");
    expect(ctx.scale).toHaveBeenCalledWith(3, 3);
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 10, 20);
  });

  it("falls back to the width/height attributes or 800×600", async () => {
    const { svgToPng } = await load();
    stubImage();
    const ctx = stubCanvas() as ReturnType<typeof context>;
    await svgToPng('<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40"/>');
    expect(ctx.drawImage).toHaveBeenLastCalledWith(expect.anything(), 0, 0, 30, 40);
    await svgToPng('<svg xmlns="http://www.w3.org/2000/svg"/>');
    expect(ctx.drawImage).toHaveBeenLastCalledWith(expect.anything(), 0, 0, 800, 600);
  });

  it("fails without a canvas or when encoding fails", async () => {
    const { svgToPng } = await load();
    stubImage();
    stubCanvas({ ctx: null });
    await expect(svgToPng("<svg xmlns='http://www.w3.org/2000/svg'/>")).rejects.toThrow("Canvas unavailable");
    vi.restoreAllMocks();
    stubImage();
    stubCanvas({ blobType: null });
    await expect(svgToPng("<svg xmlns='http://www.w3.org/2000/svg'/>")).rejects.toThrow("PNG export failed");
  });
});
