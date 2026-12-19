import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as download from "@/lib/download";
import * as previewTab from "@/lib/preview-tab";
import { choose, editorValue, pickFile, renderWithIntl, setEditor } from "@/tests/render";
import SvgOptimize from "./svg-optimize";

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
  <!-- comment -->
  <title>Dot</title>
  <circle cx="5.123456" cy="5.123456" r="4"/>
</svg>`;

const worker = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/workers", async () => {
  const { optimizeSvg } = await import("@/lib/utils/image/svg-optimize");
  return {
    runSvgo: vi.fn(async (req: Parameters<typeof optimizeSvg>[0]) => {
      if (worker.fail) throw new Error("svgo crashed");
      return optimizeSvg(req);
    }),
  };
});
vi.mock("@/lib/examples", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/examples")>()),
  exampleText: vi.fn(async () => SVG),
}));

describe("SVG optimizer", () => {
  it("optimizes the example, previews both versions and downloads the result", async () => {
    const save = vi.spyOn(download, "downloadBlob").mockImplementation(() => {});
    const open = vi.spyOn(previewTab, "openSvgInTab").mockImplementation(() => {});
    const { user } = renderWithIntl(<SvgOptimize />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByTestId("svg-savings")).toHaveTextContent(/ahorro [\d.]+%/);
    expect(editorValue("Optimizado")).not.toContain("comment");
    expect(screen.getByRole("img", { name: "Antes" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Después" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ver «Después» en una pestaña nueva" }));
    expect(open).toHaveBeenCalledWith(expect.stringContaining("<svg"), expect.stringContaining("Después"));
    await user.click(screen.getByRole("button", { name: "SVG" }));
    expect(save).toHaveBeenCalledWith(expect.stringContaining("<svg"), "optimized.svg", "image/svg+xml");
  });

  it("applies the options", async () => {
    const { user } = renderWithIntl(<SvgOptimize />);
    setEditor("SVG", SVG);
    await screen.findByTestId("svg-savings");
    await choose(user, "Precisión", "0 decimales");
    await waitFor(() => expect(editorValue("Optimizado")).toMatch(/cx="5"/));
    expect(editorValue("Optimizado")).toContain("<title>Dot</title>");
    await user.click(screen.getByRole("switch", { name: "<title>" }));
    await waitFor(() => expect(editorValue("Optimizado")).not.toContain("<title>"));
    await user.click(screen.getByRole("switch", { name: "Indentar" }));
    await waitFor(() => expect(editorValue("Optimizado")).toContain("\n"));
    await user.click(screen.getByRole("switch", { name: "Multipass" }));
    await user.click(screen.getByRole("switch", { name: "viewBox" }));
    await waitFor(() => expect(editorValue("Optimizado")).toContain("<svg"));
  });

  it("reports input that is not SVG and worker failures, and opens files", async () => {
    const { user } = renderWithIntl(<SvgOptimize />);
    setEditor("SVG", "<div/>");
    expect(await screen.findByRole("alert")).toHaveTextContent("El contenido no es un SVG: falta el elemento svg.");
    worker.fail = true;
    setEditor("SVG", "<svg/>");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("svgo crashed"));
    worker.fail = false;
    pickFile(new File([SVG], "dot.svg"));
    expect(await screen.findByTestId("svg-savings")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(await screen.findByText(/Introduce contenido en el editor/)).toBeInTheDocument();
  });
});
