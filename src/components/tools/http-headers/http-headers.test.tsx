import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl, setEditor } from "@/tests/render";
import HttpHeaders from "./http-headers";

describe("HTTP headers", () => {
  it("analyses the example: findings, status line and explained headers", async () => {
    const { user } = renderWithIntl(<HttpHeaders />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    const issues = await screen.findByTestId("header-issues");
    expect(issues).toHaveTextContent("Sin Content-Security-Policy");
    expect(issues).toHaveTextContent("El servidor revela versiones de software");
    expect(screen.getAllByLabelText("Alta").length).toBeGreaterThan(0);
    expect(screen.getByText("200")).toBeInTheDocument();
    const list = screen.getByTestId("header-list");
    expect(list).toHaveTextContent("cache-control");
    expect(list).toHaveTextContent("Caché");
    expect(list).toHaveTextContent("Define cómo y durante cuánto tiempo");
  });

  it("says when nothing is wrong and clears", async () => {
    const { user } = renderWithIntl(<HttpHeaders />);
    setEditor("Cabeceras de respuesta", "x-custom: 1");
    await waitFor(() => expect(screen.getByTestId("header-list")).toHaveTextContent("x-custom"));
    setEditor(
      "Cabeceras de respuesta",
      [
        "content-security-policy: default-src 'self'; frame-ancestors 'none'",
        "strict-transport-security: max-age=63072000",
        "x-content-type-options: nosniff",
        "referrer-policy: no-referrer",
        "cache-control: no-store",
      ].join("\n"),
    );
    expect(await screen.findByText("No se han encontrado problemas.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(await screen.findByText(/Introduce contenido en el editor/)).toBeInTheDocument();
  });
});
