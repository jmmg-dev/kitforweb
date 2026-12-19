import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import { editorValue, pickFile, renderWithIntl, setEditor } from "@/tests/render";
import MarkdownTool from "./markdown";

const mermaid = vi.hoisted(() => ({ svg: "<svg data-testid='md-diagram'></svg>", error: null as string | null }));
vi.mock("@/hooks/use-mermaid", () => ({ useMermaid: () => mermaid }));

describe("Markdown", () => {
  it("previews the example with tables, highlighted code and Mermaid, and exports it", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<MarkdownTool />);
    expect(screen.getByText(/Escribe Markdown a la izquierda/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Insertar índice" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "MD" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    const preview = await screen.findByTestId("md-preview");
    expect(screen.getByRole("heading", { level: 1, name: "kitforweb" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(preview.querySelector("code.language-ts .hljs-keyword")).not.toBeNull();
    expect(screen.getByTestId("md-diagram")).toBeInTheDocument();
    expect(screen.getByTestId("md-stats")).toHaveTextContent(/palabras · 1 min/);

    await user.click(screen.getByRole("button", { name: "Insertar índice" }));
    expect(editorValue("Markdown")).toMatch(/^# kitforweb\n\n- \[Features\]\(#features\)\n/);
    await user.click(screen.getByRole("button", { name: "MD" }));
    expect(save).toHaveBeenCalledWith(
      expect.stringContaining("- [Features](#features)"),
      "kitforweb.md",
      expect.stringContaining("text/markdown"),
    );
    await user.click(screen.getByRole("button", { name: "HTML" }));
    expect(save).toHaveBeenCalledWith(expect.any(Blob), "kitforweb.html");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(await screen.findByText(/Escribe Markdown a la izquierda/)).toBeInTheDocument();
  });

  it("sanitizes HTML, shows Mermaid errors and names untitled documents", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<MarkdownTool />);
    mermaid.svg = "";
    mermaid.error = "Bad diagram";
    setEditor("Markdown", 'texto <script>alert(1)</script><img src=x onerror="alert(1)">\n\n```mermaid\nnope\n```');
    expect(await screen.findByText("Bad diagram")).toBeInTheDocument();
    const preview = screen.getByTestId("md-preview");
    expect(preview.querySelector("script")).toBeNull();
    expect(preview.querySelector("[onerror]")).toBeNull();
    await user.click(screen.getByRole("button", { name: "HTML" }));
    expect(save).toHaveBeenCalledWith(expect.any(Blob), "document.html");
    Object.assign(mermaid, { svg: "<svg data-testid='md-diagram'></svg>", error: null });

    pickFile(new File(["# Mi Documento\n\nhola"], "a.md"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Mi Documento"));
    await user.click(screen.getByRole("button", { name: "HTML" }));
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "mi-documento.html");

    // A title without letters or digits falls back to "document", not "-.html".
    pickFile(new File(["# ¡¡!!\n\nhola"], "b.md"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("¡¡!!"));
    await user.click(screen.getByRole("button", { name: "HTML" }));
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "document.html");

    pickFile(new File(["# ¿Qué es?\n\nhola"], "c.md"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("¿Qué es?"));
    await user.click(screen.getByRole("button", { name: "HTML" }));
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "qué-es.html");
  });
});
