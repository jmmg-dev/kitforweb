import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { jsonToTypes } from "@/lib/utils/json/quicktype";
import { editorValue, renderWithIntl, setEditor } from "@/tests/render";
import JsonToTs from "./json-to-ts";

// quicktype runs in a Web Worker on the site; here it runs in the test itself.
vi.mock("@/lib/workers", () => ({ runQuicktype: vi.fn(jsonToTypes) }));

describe("JSON → TypeScript", () => {
  it("generates interfaces or types, readonly, with the chosen root name", async () => {
    const { user } = renderWithIntl(<JsonToTs />);
    setEditor("input.json", '{"id":1}');
    await waitFor(() => expect(editorValue("User.ts")).toMatch(/export interface User \{\s+id: number;/));
    await user.click(screen.getByRole("radio", { name: "type" }));
    await waitFor(() => expect(editorValue("User.ts")).toMatch(/export type User = \{/));
    await user.click(screen.getByRole("switch", { name: "readonly" }));
    await waitFor(() => expect(editorValue("User.ts")).toContain("readonly id: number;"));
    fireEvent.change(screen.getByRole("textbox", { name: "Tipo raíz" }), { target: { value: "order item" } });
    await waitFor(() => expect(editorValue("OrderItem.ts")).toContain("OrderItem"));
  });

  it("points TypeScript pasted on the JSON side to the other direction", async () => {
    renderWithIntl(<JsonToTs />);
    setEditor("input.json", "interface A { id: number }");
    expect(await screen.findByRole("alert")).toHaveTextContent("El contenido parece TypeScript");
  });

  it("generates sample JSON from types, with or without optional fields", async () => {
    const { user } = renderWithIntl(<JsonToTs />);
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.getByText("TS → JSON")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(JSON.parse(editorValue("sample.json"))).toHaveProperty("email"));
    await user.click(screen.getByRole("switch", { name: "Campos opcionales" }));
    await waitFor(() => expect(JSON.parse(editorValue("sample.json"))).not.toHaveProperty("email"));
  });
});
