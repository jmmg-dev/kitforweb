import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl } from "@/tests/render";
import UuidTool from "./uuid";

const items = () =>
  within(screen.getByTestId("uuid-list"))
    .getAllByRole("listitem")
    .map((li) => li.textContent!);

describe("UUID", () => {
  it("generates batches with the chosen format", async () => {
    const { user } = renderWithIntl(<UuidTool />);
    expect(items()).toHaveLength(5);
    expect(items()[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4/);

    fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "2" } });
    expect(items()).toHaveLength(2);
    await user.click(screen.getByRole("radio", { name: "v7" }));
    expect(items()[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    await user.click(screen.getByRole("switch", { name: "Mayúsculas" }));
    await user.click(screen.getByRole("switch", { name: "Guiones" }));
    await user.click(screen.getByRole("switch", { name: "{ }" }));
    expect(items()[0]).toMatch(/^\{[0-9A-F]{32}\}$/);

    const before = items();
    await user.click(screen.getByRole("button", { name: "Regenerar" }));
    expect(items()).not.toEqual(before);
  });

  it("inspects a pasted UUID", async () => {
    const { user } = renderWithIntl(<UuidTool />);
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    const info = screen.getByTestId("uuid-info");
    expect(info).toHaveTextContent("Versión 7");
    expect(info).toHaveTextContent("Creado");
    expect(info).toHaveTextContent("ordenable");

    const input = screen.getByLabelText("Pega un UUID para validarlo");
    fireEvent.change(input, { target: { value: "00000000-0000-0000-0000-000000000000" } });
    expect(screen.getByTestId("uuid-info")).toHaveTextContent("UUID nulo");
    fireEvent.change(input, { target: { value: "not-a-uuid" } });
    expect(screen.getByRole("alert")).toHaveTextContent("No es un UUID válido.");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(input).toHaveValue("");
  });
});
