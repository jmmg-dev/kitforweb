import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import { encodeShareState } from "@/lib/utils/share/hash";
import { choose, editorValue, pickFile, renderWithIntl, setEditor, stubClipboard } from "@/tests/render";
import MermaidEditor from "./mermaid-editor";
import { mermaidTemplates, templateOf, type MermaidTemplate } from "./templates";

const mermaid = vi.hoisted(() => ({ error: null as string | null }));
vi.mock("@/hooks/use-mermaid", () => ({
  useMermaid: (code: string) => ({
    svg: code ? "<svg data-testid='diagram'></svg>" : "",
    error: code ? mermaid.error : null,
  }),
}));
vi.mock("@/lib/svg-export", () => ({
  svgToPng: vi.fn(async () => new Blob(["png"])),
  embedFont: vi.fn(async (svg: string) => svg),
}));

const scale = () => (screen.getByTestId("diagram").parentElement as HTMLElement).style.transform;

describe("templateOf", () => {
  it("recognises the type of every template, also after front matter and comments", () => {
    for (const key of Object.keys(mermaidTemplates) as MermaidTemplate[]) {
      expect(templateOf(mermaidTemplates[key])).toBe(key);
    }
    expect(templateOf("---\ntitle: x\n---\n%% note\n\ngraph TD\n  A")).toBe("flowchart");
    expect(templateOf("")).toBeNull();
    expect(templateOf("block-beta")).toBeNull();
  });
});

describe("Mermaid editor", () => {
  it("renders the default flowchart, zooms and exports it", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const { user } = renderWithIntl(<MermaidEditor />);
    expect(editorValue("Código Mermaid")).toBe(mermaidTemplates.flowchart);
    expect(await screen.findByTestId("diagram")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Acercar" }));
    expect(scale()).toBe("scale(1.25)");
    await user.click(screen.getByRole("button", { name: "Alejar" }));
    await user.click(screen.getByRole("button", { name: "Alejar" }));
    expect(scale()).toBe("scale(0.8)");
    await user.click(screen.getByRole("button", { name: "Restablecer zoom 80%" }));
    expect(scale()).toBe("scale(1)");
    const preview = screen.getByTestId("mermaid-preview");
    fireEvent.wheel(preview, { deltaY: -100, ctrlKey: true });
    expect(scale()).toBe("scale(1.1)");
    fireEvent.wheel(preview, { deltaY: 100, metaKey: true });
    fireEvent.wheel(preview, { deltaY: 100 });
    expect(scale()).toBe("scale(0.99)");
    await user.click(screen.getByRole("button", { name: "Restablecer vista" }));
    expect(scale()).toBe("scale(1)");

    await user.click(screen.getByRole("button", { name: "SVG" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), "diagram.svg"));
    await user.click(screen.getByRole("button", { name: "PNG" }));
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "diagram.png"));
  });

  it("loads templates, shows errors, clears and shares", async () => {
    const { user } = renderWithIntl(<MermaidEditor />);
    const writeText = stubClipboard();
    await choose(user, "Plantillas", "Diagrama de secuencia");
    expect(editorValue("Código Mermaid")).toBe(mermaidTemplates.sequence);

    mermaid.error = "Parse error on line 2";
    setEditor("Código Mermaid", "flowchart LR\n  A -->");
    expect(await screen.findByRole("alert")).toHaveTextContent("Parse error on line 2");
    mermaid.error = null;

    await user.click(screen.getByRole("button", { name: "Compartir" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("#"));
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(await screen.findByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    // The example is the last type of diagram that was open, also after clearing it.
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(editorValue("Código Mermaid")).toBe(mermaidTemplates.flowchart);
    await choose(user, "Plantillas", "Ramas de Git");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(editorValue("Código Mermaid")).toBe(mermaidTemplates.git);
  });

  it("opens a file and switches between dragging the diagram and the normal pointer", async () => {
    const { user } = renderWithIntl(<MermaidEditor />);
    const preview = await screen.findByTestId("mermaid-preview");
    expect(screen.getByRole("button", { name: "Arrastrar para mover" })).toHaveAttribute("aria-pressed", "true");
    expect(preview.style.cursor).toBe("grab");
    await user.click(screen.getByRole("button", { name: "Puntero normal" }));
    expect(screen.getByRole("button", { name: "Puntero normal" })).toHaveAttribute("aria-pressed", "true");
    expect(preview.style.cursor).toBe("");

    pickFile(new File(['pie\n  "A": 1'], "a.mmd"));
    await waitFor(() => expect(editorValue("Código Mermaid")).toBe('pie\n  "A": 1'));
  });

  it("opens the diagram of a shared link", () => {
    window.location.hash = encodeShareState({ code: 'pie\n  "A": 1' });
    renderWithIntl(<MermaidEditor />);
    expect(editorValue("Código Mermaid")).toBe('pie\n  "A": 1');
  });
});
