import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import { editorValue, renderWithIntl, setEditor } from "@/tests/render";
import { handoff } from "@/lib/handoff";
import Base64 from "./base64";

const ENCODED = "SG9sYSwga2l0Zm9yd2ViIPCfkYs=";
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const pickFile = (file: File) =>
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });

describe("Base64", () => {
  it("decodes Base64 handed over by the smart detector instead of encoding it again", async () => {
    handoff.put("base64", ENCODED, "base64");
    renderWithIntl(<Base64 />);
    await waitFor(() => expect(editorValue("Texto")).toBe("Hola, kitforweb 👋"));
  });

  it("encodes the example, as Base64URL and as a data URL", async () => {
    const { user } = renderWithIntl(<Base64 />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("Base64")).toBe(ENCODED));
    expect(screen.getByRole("status")).toHaveTextContent("28 B");

    setEditor("Texto", "??>");
    await user.click(screen.getByRole("switch", { name: "Base64URL" }));
    await waitFor(() => expect(editorValue("Base64")).toBe("Pz8-"));
    await user.click(screen.getByRole("switch", { name: "Data URL" }));
    await waitFor(() => expect(editorValue("Base64")).toBe("data:text/plain;charset=utf-8;base64,Pz8+"));
  });

  it("decodes text, reports errors and swaps back", async () => {
    const { user } = renderWithIntl(<Base64 />);
    await user.click(screen.getByRole("radio", { name: "Decodificar" }));
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    setEditor("Base64", ENCODED);
    await waitFor(() => expect(editorValue("Texto")).toBe("Hola, kitforweb 👋"));
    setEditor("Base64", "a");
    expect(await screen.findByRole("alert")).toHaveTextContent("Longitud no válida");

    setEditor("Base64", "SGk=");
    await waitFor(() => expect(editorValue("Texto")).toBe("Hi"));
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.getByRole("radio", { name: "Codificar" })).toBeChecked();
    expect(editorValue("Texto")).toBe("Hi");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(editorValue("Texto")).toBe("");
  });

  it("previews and downloads decoded binary data", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<Base64 />);
    await user.click(screen.getByRole("radio", { name: "Decodificar" }));
    setEditor("Base64", btoa(String.fromCharCode(...PNG)));
    expect(await screen.findByRole("img", { name: "Imagen decodificada" })).toBeInTheDocument();
    expect(screen.getByText(/image\/png · 12 B/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Descargar" }));
    expect(save).toHaveBeenCalledWith(expect.any(Blob), "decoded.png");

    setEditor("Base64", btoa("\u0000\u0001\u0002ÿ"));
    expect(await screen.findByText(/Datos binarios/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Descargar" }));
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "decoded.bin");
  });

  it("encodes a file, with its preview and as a data URL", async () => {
    const { user } = renderWithIntl(<Base64 />);
    await user.click(screen.getByRole("radio", { name: "Decodificar" }));
    pickFile(new File([PNG], "dot.png", { type: "image/png" }));
    expect(await screen.findByRole("img", { name: "dot.png" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Codificar" })).toBeChecked();
    expect(screen.getByText("dot.png · 12 B")).toBeInTheDocument();
    await waitFor(() => expect(editorValue("Base64")).toBe("iVBORw0KGgoAAAAA"));
    await user.click(screen.getByRole("switch", { name: "Data URL" }));
    await waitFor(() => expect(editorValue("Base64")).toBe("data:image/png;base64,iVBORw0KGgoAAAAA"));

    // Swapping a file goes back to an empty decoder, not to the file's Base64.
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(editorValue("Base64")).toBe("");
  });

  it("encodes a file without a type and closes it", async () => {
    const { user } = renderWithIntl(<Base64 />);
    await user.click(screen.getByRole("button", { name: "Codificar un archivo" }));
    pickFile(new File(["hi"], "raw"));
    await screen.findByText("raw · 2 B");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Data URL" }));
    await waitFor(() => expect(editorValue("Base64")).toBe("data:application/octet-stream;base64,aGk="));
    await user.click(screen.getAllByRole("button", { name: "Limpiar" })[1]);
    expect(screen.getByRole("textbox", { name: "Texto" })).toBeInTheDocument();

    pickFile(new File(["x"], "x.txt"));
    await screen.findByText("x.txt · 1 B");
    await user.click(screen.getByRole("radio", { name: "Decodificar" }));
    expect(screen.getByRole("textbox", { name: "Base64" })).toBeInTheDocument();
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [] } });
  });

  it("remembers the mode, unless the smart detector brings other content", async () => {
    const { user, unmount } = renderWithIntl(<Base64 />);
    await user.click(screen.getByRole("radio", { name: "Decodificar" }));
    await waitFor(() => expect(localStorage.getItem("kfw:input:base64:mode")).toContain("decode"));
    unmount();
    const again = renderWithIntl(<Base64 />);
    await waitFor(() => expect(screen.getByRole("radio", { name: "Decodificar" })).toBeChecked());
    again.unmount();
    handoff.put("base64", "plain text");
    renderWithIntl(<Base64 />);
    expect(screen.getByRole("radio", { name: "Codificar" })).toBeChecked();
  });
});
