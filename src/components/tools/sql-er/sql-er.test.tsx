import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import { editorValue, pickFile, renderWithIntl, setEditor } from "@/tests/render";
import SqlEr from "./sql-er";

const mermaid = vi.hoisted(() => ({ svg: "<svg data-testid='er-svg'></svg>", error: null as string | null }));
vi.mock("@/hooks/use-mermaid", () => ({ useMermaid: (code: string) => (code ? mermaid : { svg: "", error: null }) }));
vi.mock("@/lib/svg-export", () => ({
  svgToPng: vi.fn(async () => new Blob(["png"])),
  embedFont: vi.fn(async (svg: string) => svg),
}));

describe("SQL → ER diagram", () => {
  it("draws the example, exports it and links to the Mermaid editor", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<SqlEr />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByTestId("er-summary")).toHaveTextContent(/4 tablas/);
    expect(screen.getByTestId("er-svg")).toBeInTheDocument();

    // Zoom, like the Mermaid editor
    const zoomed = () => (screen.getByTestId("er-svg").closest("[style]") as HTMLElement).style.transform;
    await user.click(screen.getByRole("button", { name: "Acercar" }));
    expect(zoomed()).toBe("scale(1.25)");
    await user.click(screen.getByRole("button", { name: "Restablecer vista" }));
    expect(zoomed()).toBe("scale(1)");

    await user.click(screen.getByRole("button", { name: "SVG" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), "schema.svg"));
    await user.click(screen.getByRole("button", { name: "PNG" }));
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "schema.png"));
    expect(screen.getByRole("link", { name: "Abrir en el editor de Mermaid" }).getAttribute("href")).toMatch(
      /^\/es\/editor-mermaid#/,
    );

    await user.click(screen.getByRole("radio", { name: "Mermaid" }));
    expect(editorValue("Mermaid")).toContain("erDiagram");
  });

  it("reports SQL without tables and Mermaid errors, and opens files", async () => {
    renderWithIntl(<SqlEr />);
    setEditor("SQL", "SELECT 1;");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La entrada no contiene ninguna sentencia CREATE TABLE.",
    );

    mermaid.error = "Parse error";
    pickFile(new File(["CREATE TABLE a (id INT PRIMARY KEY);"], "a.sql"));
    expect(await screen.findByTestId("er-summary")).toHaveTextContent("1 tabla · 0 relaciones");
    expect(screen.getByText("Parse error")).toBeInTheDocument();
    mermaid.error = null;
  });
});
