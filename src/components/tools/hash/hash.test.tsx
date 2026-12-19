import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pickFile, renderWithIntl } from "@/tests/render";
import { handoff } from "@/lib/handoff";
import HashTool from "./hash";

const FOX_SHA256 = "d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592";

describe("Hash", () => {
  it("puts a checksum from the smart detector in the expected hash, not in the text", () => {
    handoff.put("hash", ` ${FOX_SHA256}  `, "hex-digest");
    renderWithIntl(<HashTool />);
    expect(screen.getByLabelText("Hash esperado (opcional)")).toHaveValue(FOX_SHA256);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
  });

  it("hashes the example in every algorithm and encoding, and finds the expected hash", async () => {
    const { user } = renderWithIntl(<HashTool />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByTestId("digest-SHA-256")).toHaveTextContent(FOX_SHA256);
    expect(screen.getByTestId("digest-MD5")).toHaveTextContent("9e107d9d372bb6826bd81d3542a419d6");
    expect(screen.getByTestId("digest-SHA-256-sri")).toHaveTextContent(/^sha256-/);
    expect(screen.getAllByText(/Vulnerable a colisiones/)).toHaveLength(2);

    const expected = screen.getByLabelText("Hash esperado (opcional)");
    fireEvent.change(expected, { target: { value: FOX_SHA256.toUpperCase() } });
    expect(screen.getByRole("status")).toHaveTextContent("Coincide con el hash SHA-256");
    fireEvent.change(expected, { target: { value: "abc" } });
    expect(screen.getByRole("status")).toHaveTextContent("No coincide con ninguno de los hashes calculados");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(expected).toHaveValue("");
  });

  it("hashes a file and goes back to text", async () => {
    const { user } = renderWithIntl(<HashTool />);
    pickFile(new File(["The quick brown fox jumps over the lazy dog"], "fox.txt"));
    expect(await screen.findByText(/fox\.txt · 43 B/)).toBeInTheDocument();
    expect(await screen.findByTestId("digest-SHA-256")).toHaveTextContent(FOX_SHA256);
    pickFile(new File([], "none"));
    await user.click(screen.getAllByRole("button", { name: "Limpiar" }).at(-1)!);
    expect(screen.getByRole("textbox", { name: "Texto" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Calcular de un archivo" }));
  });
});
