import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editorValue, renderWithIntl, setEditor } from "@/tests/render";
import XmlJson from "./xml-json";

describe("XML ↔ JSON", () => {
  it("converts XML with the attribute prefix and typed values", async () => {
    const { user } = renderWithIntl(<XmlJson />);
    setEditor("input.xml", '<a id="1"><n>2</n></a>');
    await waitFor(() => expect(JSON.parse(editorValue("output.json"))).toEqual({ a: { "@_id": 1, n: 2 } }));
    await user.click(screen.getByRole("switch", { name: "Tipar números y booleanos" }));
    await waitFor(() => expect(JSON.parse(editorValue("output.json"))).toEqual({ a: { "@_id": "1", n: "2" } }));
    fireEvent.change(screen.getByRole("textbox", { name: "Prefijo de atributos" }), { target: { value: "at_" } });
    await waitFor(() => expect(JSON.parse(editorValue("output.json"))).toEqual({ a: { at_id: "1", n: "2" } }));
  });

  it("translates XML syntax errors and marks them in the input", async () => {
    renderWithIntl(<XmlJson />);
    setEditor("input.xml", "< a/>");
    expect(await screen.findByRole("alert")).toHaveTextContent("Una etiqueta no puede empezar con un espacio");
    expect(screen.getByRole("alert")).toHaveTextContent("Lín 1, Col");
    expect(screen.getByRole("textbox", { name: "input.xml" }).dataset.diagnostics).toContain("Una etiqueta");
  });

  it("converts JSON to XML after swapping, carrying the output over", async () => {
    const { user } = renderWithIntl(<XmlJson />);
    setEditor("input.xml", "<a>1</a>");
    await waitFor(() => expect(editorValue("output.json")).not.toBe(""));
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    await waitFor(() => expect(editorValue("output.xml")).toContain("<a>1</a>"));
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("output.xml")).toContain('<invoice number="INV-2026-042">'));
  });
});
