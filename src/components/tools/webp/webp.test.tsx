import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import * as previewTab from "@/lib/preview-tab";
import { pickFile, renderWithIntl } from "@/tests/render";
import WebpConverter from "./webp";

const canvas = vi.hoisted(() => ({
  fail: false,
  ctx: { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: "" },
}));
vi.mock("@/lib/image-canvas", () => ({
  loadImage: vi.fn(async () => {
    if (canvas.fail) throw new Error("unreadable");
    return { width: 1000, height: 500, source: {}, dispose: vi.fn() };
  }),
  createCanvas: vi.fn((w: number, h: number) => [{ width: w, height: h }, canvas.ctx]),
  canvasToBlob: vi.fn(async (_c: unknown, type: string) => new Blob(["x".repeat(100)], { type })),
}));
vi.mock("@/lib/examples", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/examples")>()),
  exampleFile: vi.fn(async () => new File(["x".repeat(400)], "banner.png", { type: "image/png" })),
}));

beforeEach(() => {
  Object.assign(canvas, { fail: false });
  URL.createObjectURL = vi.fn(() => "blob:img");
  URL.revokeObjectURL = vi.fn();
});

describe("Image converter", () => {
  it("converts the example to WebP, resizes it, opens it in a tab and downloads it", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const open = vi.spyOn(previewTab, "openImageInTab").mockResolvedValue();
    const { user } = renderWithIntl(<WebpConverter />);
    expect(screen.getByText(/Elige o arrastra una imagen/)).toBeInTheDocument();
    // WebP is the only output: there is no format to choose.
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByTestId("webp-original")).toHaveTextContent("banner.png");
    expect(screen.getByText("Codificando…")).toBeInTheDocument();
    const result = await screen.findByTestId("webp-result");
    expect(result).toHaveTextContent("WEBP · 1000×500");
    expect(result).toHaveTextContent("ahorro 75%");

    fireEvent.change(screen.getByLabelText("Ancho máximo (0 = original)"), { target: { value: "200" } });
    await waitFor(() => expect(screen.getByTestId("webp-result")).toHaveTextContent("200×100"));
    screen.getByRole("slider", { name: "Calidad" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByText("79")).toBeInTheDocument();
    await screen.findByTestId("webp-result");
    await user.click(screen.getByRole("button", { name: "WEBP" }));
    expect(save).toHaveBeenCalledWith(expect.any(Blob), "banner.webp");

    await user.click(screen.getByRole("button", { name: "Ver «Original» en una pestaña nueva" }));
    expect(open).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "banner.png" }),
      "Original · Convertir a WebP",
    );
    await user.click(screen.getByRole("button", { name: "Ver «Convertida» en una pestaña nueva" }));
    expect(open).toHaveBeenLastCalledWith(expect.any(Blob), "Convertida · Convertir a WebP");
    expect(open.mock.lastCall![0].type).toBe("image/webp");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByText(/Elige o arrastra una imagen/)).toBeInTheDocument();
  });

  it("explains bigger outputs and unreadable images", async () => {
    renderWithIntl(<WebpConverter />);
    pickFile(new File(["tiny"], "tiny.png", { type: "image/png" }));
    expect(await screen.findByTestId("webp-result")).toHaveTextContent("ahorro -2400%");

    canvas.fail = true;
    pickFile(new File(["bad"], "bad.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha podido decodificar la imagen.");
  });
});
