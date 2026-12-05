import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { handoff } from "@/lib/handoff";
import { editorValue, renderWithIntl } from "@/tests/render";
import MetaTags from "./meta-tags";

const code = () => editorValue("Etiquetas para pegar en <head>");
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Meta tags", () => {
  it("shows placeholders, then previews and tags for the example", async () => {
    const { user } = renderWithIntl(<MetaTags />);
    expect(screen.getByTestId("preview-google")).toHaveTextContent("El título de tu página");
    expect(screen.getByText("1200 × 630")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(screen.getByTestId("preview-google")).toHaveTextContent("kitforweb.com › en");
    expect(document.querySelectorAll("img")).toHaveLength(3);
    expect(code()).toContain('<meta property="og:image" content="https://kitforweb.com/en/opengraph-image"');
    expect(code()).toContain('content="@kitforweb"');
    expect(screen.getByText(/\/160 · algo corto|\/160/)).toBeInTheDocument();

    change("Tipo", "article");
    expect(code()).toContain('content="article"');
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByLabelText("Título")).toHaveValue("");
  });

  it("flags short and long texts and fills every field", () => {
    renderWithIntl(<MetaTags />);
    change("Título", "Hola");
    expect(screen.getByText("4/60 · algo corto")).toBeInTheDocument();
    change("Título", "x".repeat(70));
    expect(screen.getByText("70/60 · se cortará")).toBeInTheDocument();
    change("Descripción", "Una descripción breve");
    change("URL de la página", "https://example.org/blog/post");
    change("Nombre del sitio", "Blog");
    change("Cuenta de X / Twitter", "@blog");
    change("Idioma (es_ES)", "es_ES");
    expect(code()).toContain('content="Blog"');
    expect(code()).toContain("es_ES");
    expect(screen.getAllByText("example.org").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Una descripción breve").length).toBeGreaterThan(0);
  });

  it("starts empty when the stored state is not valid JSON", () => {
    handoff.put("meta-tags", "{broken");
    renderWithIntl(<MetaTags />);
    expect(screen.getByLabelText("Título")).toHaveValue("");
  });
});
