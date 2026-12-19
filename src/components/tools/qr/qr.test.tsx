import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import { choose, pickFile, renderWithIntl } from "@/tests/render";
import Qr from "./qr";

vi.mock("@/lib/svg-export", () => ({ svgToPng: vi.fn(async () => new Blob(["png"])) }));
vi.mock("@/lib/image-canvas", () => ({
  emojiToDataUrl: vi.fn((emoji: string) => `data:image/png;base64,${btoa(encodeURIComponent(emoji))}`),
}));
vi.mock("@/lib/examples", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/examples")>()),
  exampleFile: vi.fn(async () => new File(["<svg/>"], "icon.svg", { type: "image/svg+xml" })),
}));

const info = () => screen.getByTestId("qr-info");

describe("QR code", () => {
  it("encodes the example with its logo at the highest correction, and downloads it", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<Qr />);
    expect(screen.getByText(/Introduce un texto o una URL/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByRole("img", { name: "Código QR generado" })).toBeInTheDocument();
    await waitFor(() => expect(info()).toHaveTextContent("nivel H"));
    expect(screen.getByTestId("qr-payload")).toHaveTextContent("https://kitforweb.com/en/qr-code-generator");

    await user.click(screen.getByRole("button", { name: "SVG" }));
    expect(save).toHaveBeenCalledWith(expect.stringContaining("<svg"), "qr.svg", "image/svg+xml");
    await user.click(screen.getByRole("button", { name: "PNG" }));
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "qr.png"));

    await user.click(screen.getByRole("button", { name: "Quitar logo" }));
    expect(info()).toHaveTextContent("nivel M");
    await choose(user, "Corrección de errores", "Q · 25%");
    expect(info()).toHaveTextContent("nivel Q");
    await user.click(screen.getByRole("switch", { name: "Margen de silencio (recomendado)" }));
    fireEvent.change(screen.getByLabelText("Color"), { target: { value: "red" } });
    fireEvent.change(screen.getByLabelText("Fondo"), { target: { value: "not a color" } });
    expect(decodeURIComponent(screen.getByTestId("qr-image").getAttribute("src")!)).toContain("#ff0000");
    await user.click(screen.getByRole("button", { name: "PNG" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(3));
  });

  it("builds WiFi and contact codes, hiding the WiFi password", async () => {
    const { user } = renderWithIntl(<Qr />);
    await user.click(screen.getByRole("radio", { name: "WiFi" }));
    expect(screen.getByText(/Introduce un texto o una URL/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nombre de la red (SSID)"), { target: { value: "Casa" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "secreto" } });
    await user.click(screen.getByRole("radio", { name: "WEP" }));
    await user.click(screen.getByRole("switch", { name: "Red oculta" }));
    const payload = screen.getByTestId("qr-payload");
    expect(payload).toHaveTextContent("WIFI:T:WEP;S:Casa;P:••••");
    expect(payload).not.toHaveTextContent("secreto");
    expect(payload).toHaveTextContent("H:true");

    await user.click(screen.getByRole("radio", { name: "Contacto" }));
    expect(screen.getByText(/Introduce un texto o una URL/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    expect(screen.getByTestId("qr-payload")).toHaveTextContent("BEGIN:VCARD");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByLabelText("Nombre")).toHaveValue("");
  });

  it("puts an emoji from any category in the center of the QR", async () => {
    const { user } = renderWithIntl(<Qr />);
    fireEvent.change(screen.getByLabelText("Texto o URL"), { target: { value: "hola" } });
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(8);
    expect(screen.getByRole("tab", { name: "Caras y emociones" })).toHaveAttribute("aria-selected", "true");
    // Hearts are smileys for Unicode, not symbols.
    expect(screen.getByRole("tabpanel", { name: "Caras y emociones" })).toContainElement(
      screen.getByRole("button", { name: "❤️" }),
    );
    await user.click(screen.getByRole("tab", { name: "Comida y bebida" }));
    expect(screen.getByRole("tabpanel", { name: "Comida y bebida" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "❤️" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "🍔" }));
    expect(await screen.findByRole("button", { name: "Quitar logo" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(info()).toHaveTextContent("nivel H");
    expect(decodeURIComponent(screen.getByTestId("qr-image").getAttribute("src")!)).toContain(
      `<image href="data:image/png;base64,${btoa(encodeURIComponent("🍔"))}"`,
    );
  });

  it("reports text too long for a QR code and accepts a logo file", async () => {
    renderWithIntl(<Qr />);
    pickFile(new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }));
    expect(await screen.findByRole("button", { name: "Quitar logo" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Texto o URL"), { target: { value: "x".repeat(3000) } });
    expect(screen.getByRole("alert")).toHaveTextContent("Los datos superan la capacidad de un código QR");
  });
});
