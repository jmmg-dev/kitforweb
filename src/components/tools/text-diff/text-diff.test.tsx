import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { computeDiff } from "@/lib/utils/text/diff";
import { editorValue, pickFile, renderWithIntl, setEditor } from "@/tests/render";
import TextDiff from "./text-diff";

const worker = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/workers", async () => {
  const { computeDiff: diff } = await import("@/lib/utils/text/diff");
  return {
    runDiffInWorker: vi.fn(async (req: Parameters<typeof computeDiff>[0]) => {
      if (worker.fail) throw new Error("worker crashed");
      return diff(req);
    }),
  };
});

describe("Text diff", () => {
  it("compares the example side by side and inline", async () => {
    const { user } = renderWithIntl(<TextDiff />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() =>
      expect(screen.getByTestId("diff-summary")).toHaveTextContent("0 añadidas0 eliminadas3 modificadas"),
    );
    const table = screen.getByTestId("diff-table");
    expect(table.querySelectorAll('tr[data-kind="replace"]').length).toBeGreaterThan(0);

    await user.click(screen.getByRole("radio", { name: "En línea" }));
    expect(screen.getByTestId("diff-table").querySelectorAll('tr[data-kind="del"]').length).toBe(3);

    await user.click(screen.getByRole("switch", { name: "Solo cambios" }));
    const lines = Array.from({ length: 12 }, (_, i) => `line ${i}`);
    setEditor("Original", [...lines, "old"].join("\n"));
    setEditor("Modificado", [...lines, "new"].join("\n"));
    await waitFor(() => expect(screen.getByTestId("diff-table")).toHaveTextContent(/líneas? sin cambios/));
    await user.click(screen.getByRole("radio", { name: "Lado a lado" }));
    expect(screen.getByTestId("diff-table")).toHaveTextContent(/líneas? sin cambios/);

    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(editorValue("Original")).toContain("new");
  });

  it("shows inserts, deletes and identical texts, with the ignore options", async () => {
    const { user } = renderWithIntl(<TextDiff />);
    setEditor("Original", "a\nb\nc");
    setEditor("Modificado", "a\nc\nd");
    await waitFor(() =>
      expect(screen.getByTestId("diff-summary")).toHaveTextContent("1 añadida1 eliminada0 modificadas"),
    );
    await user.click(screen.getByRole("radio", { name: "En línea" }));
    const table = screen.getByTestId("diff-table");
    expect(within(table).getByText("+")).toBeInTheDocument();

    setEditor("Modificado", "A\nB\nC  ");
    await user.click(screen.getByRole("switch", { name: "Ignorar mayúsculas" }));
    await user.click(screen.getByRole("switch", { name: "Ignorar espacios" }));
    expect(await screen.findByText("Los dos textos son idénticos.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(await screen.findByText(/Introduce contenido en el editor/)).toBeInTheDocument();
  });

  it("jumps between changes with the arrows and the markers beside the scrollbar", async () => {
    const scrollTo = vi.fn();
    Element.prototype.scrollTo = scrollTo;
    const { user } = renderWithIntl(<TextDiff />);
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    // The example changes lines 1, 4 and 6: three separate changes
    expect(await screen.findByText("3 cambios")).toBeInTheDocument();
    const markers = within(screen.getByTestId("diff-markers")).getAllByRole("button");
    expect(markers).toHaveLength(3);
    expect(markers[0].className).toContain("bg-warning");
    // Modified lines are drawn in the warning colour, their changed words in orange
    const table = screen.getByTestId("diff-table");
    expect(table.querySelector('tr[data-kind="replace"] td.bg-warning\\/15')).not.toBeNull();
    expect(table.querySelector('tr[data-kind="replace"] span.bg-modified\\/50')).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Cambio siguiente" }));
    expect(screen.getByText("Cambio 1 de 3")).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalled();
    const current = () => table.querySelectorAll('tr[class*="shadow"]');
    expect(current()).toHaveLength(1);
    expect(current()[0]).toHaveAttribute("data-block", "0");

    await user.click(screen.getByRole("button", { name: "Cambio anterior" }));
    expect(screen.getByText("Cambio 3 de 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cambio siguiente" }));
    expect(screen.getByText("Cambio 1 de 3")).toBeInTheDocument();
    await user.click(markers[1]);
    expect(screen.getByText("Cambio 2 de 3")).toBeInTheDocument();

    // Inline: both rows of the modified line are marked; a new diff starts over
    await user.click(screen.getByRole("radio", { name: "En línea" }));
    expect(screen.getByTestId("diff-table").querySelectorAll('tr[class*="shadow"]')).toHaveLength(2);
    setEditor("Modificado", "other");
    await waitFor(() => expect(screen.queryByText(/Cambio \d de/)).toBeNull());
  });

  it("opens files into each side and reports worker errors", async () => {
    renderWithIntl(<TextDiff />);
    pickFile(new File(["left"], "l.txt"), 0);
    await waitFor(() => expect(editorValue("Original")).toBe("left"));
    pickFile(new File(["right"], "r.txt"), 1);
    await waitFor(() => expect(editorValue("Modificado")).toBe("right"));
    worker.fail = true;
    setEditor("Modificado", "other");
    expect(await screen.findByRole("alert")).toHaveTextContent("worker crashed");
    worker.fail = false;
  });
});
