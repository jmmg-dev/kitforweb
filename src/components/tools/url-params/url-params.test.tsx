import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl, setEditor } from "@/tests/render";
import UrlParams from "./url-params";

describe("URL params", () => {
  it("breaks the example into path, query and fragment, and rebuilds it after edits", async () => {
    const { user } = renderWithIntl(<UrlParams />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    const query = await screen.findByRole("region", { name: "Query string" });
    expect(within(query).getByRole("textbox", { name: "Valor de q" })).toHaveValue("café con leche");
    expect(within(query).getByText("#2")).toBeInTheDocument();
    expect(within(query).getByText("JSON")).toBeInTheDocument();
    expect(within(query).getByText("app.example.com/callback", { exact: false })).toBeInTheDocument();
    const segments = screen.getByRole("region", { name: "Segmentos de la ruta" });
    expect(within(segments).getByText(/Número/)).toBeInTheDocument();
    const fragment = screen.getByRole("region", { name: "Fragmento (#)" });
    expect(within(fragment).getByText("JWT")).toBeInTheDocument();
    expect(screen.getByText("shop.example.com")).toBeInTheDocument();

    fireEvent.change(within(query).getByRole("textbox", { name: "Valor de q" }), { target: { value: "té" } });
    fireEvent.change(within(segments).getByRole("textbox", { name: "Segmento 2" }), { target: { value: "7" } });
    fireEvent.change(within(fragment).getByRole("textbox", { name: "Valor de expires_in" }), {
      target: { value: "60" },
    });
    const rebuilt = screen.getByTestId("rebuilt-url");
    expect(rebuilt).toHaveTextContent("/stores/7/search?q=t%C3%A9");
    expect(rebuilt).toHaveTextContent("expires_in=60");

    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar parámetros…" }), { target: { value: "utm" } });
    expect(within(query).getByRole("textbox", { name: "Valor de utm_source" })).toBeInTheDocument();
    expect(within(query).queryByRole("textbox", { name: "Valor de q" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar parámetros…" }), { target: { value: "zzz" } });
    expect(within(query).getByText("Sin parámetros.")).toBeInTheDocument();
  });

  it("labels data-like segments and rejects text that is not a URL", async () => {
    renderWithIntl(<UrlParams />);
    setEditor("URL", "https://api.example.com/users/2024-03-10/123e4567-e89b-12d3-a456-426614174000");
    const segments = await screen.findByRole("region", { name: "Segmentos de la ruta" });
    expect(within(segments).getByText(/Fecha/)).toBeInTheDocument();
    expect(within(segments).getByText(/UUID/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Fragmento (#)" })).not.toBeInTheDocument();

    setEditor("URL", "no es una url");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("No parece una URL válida."));
  });
});
