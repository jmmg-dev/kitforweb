import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editorValue, pickFile, renderWithIntl, setEditor } from "@/tests/render";
import JsonDiff from "./json-diff";

describe("JSON diff", () => {
  it("lists what was added, removed and changed in the example", async () => {
    const { user } = renderWithIntl(<JsonDiff />);
    expect(screen.getByText(/Introduce un documento JSON en cada editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    const list = await screen.findByRole("list", { name: "Diferencias" });
    expect(screen.getByText("2 añadidos")).toBeInTheDocument();
    expect(screen.getByText("1 eliminados")).toBeInTheDocument();
    expect(screen.getByText("2 modificados")).toBeInTheDocument();
    expect(within(list).getAllByLabelText("Añadido")).toHaveLength(2);
    expect(within(list).getByLabelText("Eliminado")).toBeInTheDocument();
    expect(within(list).getByText('"London"')).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(editorValue("Original")).toContain('"license"');
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(editorValue("Modificado")).toBe("");
  });

  it("says when both documents are identical and truncates long values", async () => {
    renderWithIntl(<JsonDiff />);
    setEditor("Original", '{"a": 1}');
    setEditor("Modificado", '{ "a": 1 }');
    expect(await screen.findByText("Los dos documentos son equivalentes.")).toBeInTheDocument();
    setEditor("Modificado", JSON.stringify({ a: 1, long: "x".repeat(100) }));
    expect(await screen.findByText(/x…$/)).toBeInTheDocument();
  });

  it("marks the syntax error in the side that has it", async () => {
    renderWithIntl(<JsonDiff />);
    setEditor("Original", "{");
    setEditor("Modificado", "{}");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("El JSON Original no es válido."));
    expect(screen.getByRole("textbox", { name: "Original" }).dataset.diagnostics).not.toBe("");
    setEditor("Original", "{}");
    setEditor("Modificado", "[1,]");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("El JSON Modificado no es válido."));
    expect(screen.getByRole("alert")).toHaveTextContent(/Lín 1/);
    expect(screen.getByRole("textbox", { name: "Modificado" }).dataset.diagnostics).not.toBe("");
  });

  it("opens both documents from files", async () => {
    renderWithIntl(<JsonDiff />);
    pickFile(new File(["[1]"], "a.json"), 0);
    pickFile(new File(["[2]"], "b.json"), 1);
    expect(await screen.findByText("1 modificados")).toBeInTheDocument();
  });
});
