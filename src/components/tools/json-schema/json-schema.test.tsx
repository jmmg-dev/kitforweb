import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editorValue, pickFile, renderWithIntl, setEditor } from "@/tests/render";
import JsonSchemaTool from "./json-schema";

const editor = (label: string) => screen.getByRole("textbox", { name: label });

describe("JSON Schema", () => {
  it("validates the example and lists every error in Spanish", async () => {
    const { user } = renderWithIntl(<JsonSchemaTool />);
    expect(screen.getByText(/Introduce el esquema arriba/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    const errors = await screen.findByTestId("schema-errors");
    expect(screen.getByText(/\d+ errores/)).toBeInTheDocument();
    expect(errors).toHaveTextContent("debe ser un email válido");
    expect(errors).toHaveTextContent("additionalProperties");
    await waitFor(() => expect(editor("Datos").dataset.diagnostics).toContain("plan: debe ser uno de"));

    setEditor("Datos", '{"id": 1, "email": "a@b.co", "plan": "pro"}');
    expect(await screen.findByText("Los datos cumplen el esquema.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(editorValue("Esquema")).toBe("");
    expect(editorValue("Datos")).toBe("");
  });

  it("explains type errors and syntax errors in either editor", async () => {
    renderWithIntl(<JsonSchemaTool />);
    setEditor("Esquema", '{"type": ["string", "null"]}');
    setEditor("Datos", "42");
    expect(await screen.findByTestId("schema-errors")).toHaveTextContent(/cadena|texto|string/i);

    setEditor("Datos", '{"a": }');
    expect(await screen.findByRole("alert")).toHaveTextContent("Los datos no son un JSON válido.");
    await waitFor(() => expect(editor("Datos").dataset.diagnostics).not.toBe(""));

    setEditor("Esquema", "{");
    setEditor("Datos", "1");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("El esquema no es válido."));
    expect(editor("Esquema").dataset.diagnostics).not.toBe("");
  });

  it("generates a schema from the data", async () => {
    const { user } = renderWithIntl(<JsonSchemaTool />);
    const generate = screen.getByRole("button", { name: "Generar esquema a partir de los datos" });
    expect(generate).toBeDisabled();
    setEditor("Datos", '{"name": "Ada", "age": 36}');
    await user.click(generate);
    expect(editorValue("Esquema")).toContain('"age"');
    expect(await screen.findByText("Los datos cumplen el esquema.")).toBeInTheDocument();

    setEditor("Datos", "{");
    await user.click(generate);
    expect(editorValue("Esquema")).toContain('"age"');
  });

  it("exports the schema to Zod and OpenAPI", async () => {
    const { user } = renderWithIntl(<JsonSchemaTool />);
    await user.click(screen.getByRole("radio", { name: "Zod" }));
    expect(screen.getByText("Introduce un esquema arriba para convertirlo.")).toBeInTheDocument();
    pickFile(new File(['{"type": "object", "properties": {"id": {"type": "integer"}}}'], "s.json"), 0);
    await waitFor(() => expect(editorValue("schema.ts")).toContain("z.object"));

    await user.click(screen.getByRole("radio", { name: "OpenAPI" }));
    await waitFor(() => expect(editorValue("openapi.yaml")).toContain("integer"));
    await user.click(screen.getByRole("radio", { name: "3.0" }));
    expect(screen.getByRole("radio", { name: "3.0" })).toBeChecked();

    setEditor("Esquema", "[1]");
    expect(await screen.findByRole("alert")).toHaveTextContent("El esquema debe ser un objeto JSON.");
    setEditor("Esquema", "{");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("El esquema no es un JSON válido."));
  });

  it("loads the data from a file", async () => {
    renderWithIntl(<JsonSchemaTool />);
    pickFile(new File(['{"x": 1}'], "d.json"), 1);
    await waitFor(() => expect(editorValue("Datos")).toBe('{"x": 1}'));
  });
});
