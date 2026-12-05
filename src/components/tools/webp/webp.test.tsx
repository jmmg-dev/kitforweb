import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import { pickFile, renderWithIntl } from "@/tests/render";
import WebpConverter from "./webp";

const canvas = vi.hoisted(() => ({
  fail: false,
  avif: true,
  ctx: { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: "" },
}));
vi.mock("@/lib/image-canvas", () => ({
  loadImage: vi.fn(async () => {
    if (canvas.fail) throw new Error("unreadable");
    return { width: 1000, height: 500, source: {}, dispose: vi.fn() };
  }),
  createCanvas: vi.fn((w: number, h: number) => [{ width: w, height: h }, canvas.ctx]),
  canvasToBlob: vi.fn(async (_c: unknown, type: string) => new Blob(["x".repeat(100)], { type })),
  canEncode: vi.fn(async () => canvas.avif),
}));
vi.mock("@/lib/examples", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/examples")>()),
  exampleFile: vi.fn(async () => new File(["x".repeat(400)], "banner.png", { type: "image/png" })),
}));

beforeEach(() => {
  Object.assign(canvas, { fail: false, avif: true });
  URL.createObjectURL = vi.fn(() => "blob:img");
  URL.revokeObjectURL = vi.fn();
});

describe("Image converter", () => {
  it("converts the example to WebP, resizes it and downloads it", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<WebpConverter />);
    expect(screen.getByText(/Elige o suelta una imagen/)).toBeInTheDocument();
    expect(await screen.findByRole("radio", { name: "AVIF" })).toBeInTheDocument();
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

    await user.click(screen.getByRole("radio", { name: "JPEG" }));
    await waitFor(() => expect(screen.getByTestId("webp-result")).toHaveTextContent("JPEG"));
    expect(canvas.ctx.fillRect).toHaveBeenCalled();
    await user.click(screen.getByRole("radio", { name: "PNG" }));
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByText(/Elige o suelta una imagen/)).toBeInTheDocument();
  });

  it("explains missing AVIF support, bigger outputs and unreadable images", async () => {
    canvas.avif = false;
    renderWithIntl(<WebpConverter />);
    expect(await screen.findByText(/no puede codificar AVIF/)).toBeInTheDocument();
    pickFile(new File(["tiny"], "tiny.png", { type: "image/png" }));
    expect(await screen.findByTestId("webp-result")).toHaveTextContent("ahorro -2400%");

    canvas.fail = true;
    pickFile(new File(["bad"], "bad.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha podido leer esta imagen.");
  });
});
