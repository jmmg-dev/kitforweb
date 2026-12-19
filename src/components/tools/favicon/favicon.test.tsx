import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import { pickFile, renderWithIntl } from "@/tests/render";
import Favicon from "./favicon";

// jsdom has no canvas: draw onto a stub and encode a fixed PNG.
const canvas = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/image-canvas", () => ({
  loadImage: vi.fn(async () => {
    if (canvas.fail) throw new Error("unreadable");
    return { width: 64, height: 32, source: {}, dispose: vi.fn() };
  }),
  createCanvas: vi.fn((w: number, h: number) => [
    { width: w, height: h },
    { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: "" },
  ]),
  canvasToBlob: vi.fn(async () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" })),
}));
vi.mock("@/lib/examples", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/examples")>()),
  exampleFile: vi.fn(
    async () => new File(["<svg xmlns='http://www.w3.org/2000/svg'/>"], "icon.svg", { type: "image/svg+xml" }),
  ),
}));

beforeEach(() => {
  canvas.fail = false;
  URL.createObjectURL = vi.fn(() => "blob:icon");
  URL.revokeObjectURL = vi.fn();
});

describe("Favicon", () => {
  it("generates the icons, tags and manifest from the example SVG and zips them", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<Favicon />);
    expect(screen.getByText(/Elige o arrastra una imagen/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByTestId("favicon-icons")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "apple-touch-icon.png" })).toBeInTheDocument();
    expect(screen.getByText(/48\) · favicon\.svg/)).toBeInTheDocument();
    expect(screen.getByTestId("favicon-tags")).toHaveTextContent('href="/favicon.svg"');
    expect(screen.getByText(/"name": "kitforweb"/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nombre de la app"), { target: { value: "Otra" } });
    expect(screen.getByText(/"name": "Otra"/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Color del tema"), { target: { value: "#ff0000" } });
    expect(screen.getByTestId("favicon-tags")).toHaveTextContent("#ff0000");

    await user.click(screen.getByRole("button", { name: "ZIP" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), "favicons.zip"), { timeout: 4000 });
  });

  it("regenerates with padding and background, and reports unreadable images", async () => {
    const { user } = renderWithIntl(<Favicon />);
    pickFile(new File(["png"], "logo.png", { type: "image/png" }));
    expect(screen.getByText("logo.png")).toBeInTheDocument();
    expect(await screen.findByTestId("favicon-icons")).toBeInTheDocument();
    expect(screen.queryByText(/48\) · favicon\.svg/)).not.toBeInTheDocument();

    screen.getByRole("slider", { name: "Margen" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText("1%")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Fondo (iconos de Apple y maskable)"), { target: { value: "#000000" } });
    expect(await screen.findByTestId("favicon-icons")).toBeInTheDocument();

    canvas.fail = true;
    pickFile(new File(["bad"], "bad.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha podido decodificar la imagen.");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByText(/Elige o arrastra una imagen/)).toBeInTheDocument();
  });
});
