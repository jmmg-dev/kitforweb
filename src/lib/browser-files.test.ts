// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadBlob } from "./download";
import { brandExamples, exampleFile, exampleText } from "./examples";
import { openImageInTab, openSvgInTab } from "./preview-tab";

beforeEach(() => {
  vi.useFakeTimers();
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("downloadBlob", () => {
  it("saves text and blobs through a temporary link", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadBlob("hello", "a.txt");
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    expect(await blob.text()).toBe("hello");
    expect(blob.type).toBe("text/plain;charset=utf-8");
    downloadBlob(new Blob(["x"], { type: "image/png" }), "a.png");
    expect(click).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });
});

describe("openSvgInTab", () => {
  it("shows the SVG through an <img> in a page that runs no scripts", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    openSvgInTab("<svg><script>alert(1)</script></svg>", 'A "<b>" & co');
    expect(open).toHaveBeenCalledWith("blob:test", "_blank", "noopener");
    const html = await (vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob).text();
    expect(html).toContain("default-src 'none'; img-src data:");
    expect(html).toContain("<title>A &quot;&lt;b&gt;&quot; &amp; co</title>");
    expect(html).toContain(`src="data:image/svg+xml;charset=utf-8,${encodeURIComponent("<svg><script>")}`);
    expect(html).not.toContain("<script>");
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
});

describe("openImageInTab", () => {
  it("shows an image file as a data: URL in the same script-free page", async () => {
    vi.useRealTimers();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    await openImageInTab(new Blob(["RIFF"], { type: "image/webp" }), "Convertida");
    expect(open).toHaveBeenCalledWith("blob:test", "_blank", "noopener");
    const html = await (vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob).text();
    expect(html).toContain('src="data:image/webp;base64,');
    expect(html).toContain("<title>Convertida</title>");
  });
});

describe("brand examples", () => {
  it("loads example files and text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) =>
        path.includes("missing")
          ? new Response("", { status: 404 })
          : new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } }),
      ),
    );
    const file = await exampleFile(brandExamples.icon);
    expect(file.name).toBe("logo-icon.svg");
    expect(file.type).toBe("image/svg+xml");
    expect(await exampleText(brandExamples.wordmark)).toBe("<svg/>");
    await expect(exampleText("/examples/missing.svg")).rejects.toThrow("Example /examples/missing.svg not found (404)");
  });
});
