import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { choose, editorValue, renderWithIntl, setEditor } from "@/tests/render";
import JsonFormat from "./json-format";

describe("JSON formatter", () => {
  it("formats, re-indents, sorts and minifies the example", async () => {
    const { user } = renderWithIntl(<JsonFormat />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("JSON válido"));
    expect(editorValue("JSON formateado")).toContain('\n  "name": "kitforweb"');

    await choose(user, "Sangría", "4 espacios");
    expect(editorValue("JSON formateado")).toContain('\n    "name"');
    await choose(user, "Sangría", "Tabuladores");
    expect(editorValue("JSON formateado")).toContain('\n\t"name"');
    await user.click(screen.getByRole("switch", { name: "Ordenar claves" }));
    expect(editorValue("JSON formateado")).toMatch(/^\{\n\t"author"/);

    await user.click(screen.getByRole("radio", { name: "Minificar" }));
    expect(screen.queryByRole("combobox", { name: "Sangría" })).not.toBeInTheDocument();
    expect(editorValue("JSON formateado")).toMatch(/^\{"author":/);
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(editorValue("JSON de entrada")).toMatch(/^\{"author":/);
  });

  it("browses the JSON as a collapsible tree", async () => {
    const { user } = renderWithIntl(<JsonFormat />);
    setEditor("JSON de entrada", '{"a": {"b": {"c": [1, "two", null, true]}}}');
    await screen.findByText("JSON válido");
    await user.click(screen.getByRole("radio", { name: "Árbol" }));
    const b = screen.getByRole("button", { name: /^b/ });
    expect(b).toHaveAttribute("aria-expanded", "false");
    await user.click(b);
    await user.click(screen.getByRole("button", { name: /^c/ }));
    expect(screen.getByText('"two"')).toBeInTheDocument();
    expect(screen.getByText("null")).toBeInTheDocument();
    expect(screen.getByText("true")).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Ordenar claves" }));
    await user.click(screen.getByRole("button", { name: /^\{1\}/ }));
    expect(screen.queryByRole("button", { name: /^a/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Código" }));
    expect(editorValue("JSON formateado")).toContain('"a"');
  });

  it("lists every syntax error with its position", async () => {
    renderWithIntl(<JsonFormat />);
    setEditor("JSON de entrada", '{"a": 1,, "b": }');
    const errors = await screen.findByRole("list", { name: "Errores" });
    expect(screen.getByRole("status")).toHaveTextContent(/errores? encontrados?/);
    expect(within(errors).getAllByText(/Lín 1, Col \d+/).length).toBeGreaterThan(0);
    expect(screen.getByRole("textbox", { name: "JSON de entrada" }).dataset.diagnostics).not.toBe("");
    expect(screen.queryByRole("radio", { name: "Árbol" })).not.toBeInTheDocument();
  });
});
