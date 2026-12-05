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
    expect(screen.getByText(/Pega o escribe algo/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() =>
      expect(screen.getByTestId("diff-summary")).toHaveTextContent("3 líneas añadidas, 3 eliminadas"),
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
    await waitFor(() => expect(screen.getByTestId("diff-summary")).toHaveTextContent("1 línea añadida, 1 eliminada"));
    await user.click(screen.getByRole("radio", { name: "En línea" }));
    const table = screen.getByTestId("diff-table");
    expect(within(table).getByText("+")).toBeInTheDocument();

    setEditor("Modificado", "A\nB\nC  ");
    await user.click(screen.getByRole("switch", { name: "Ignorar mayúsculas" }));
    await user.click(screen.getByRole("switch", { name: "Ignorar espacios" }));
    expect(await screen.findByText("Los dos textos son idénticos.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(await screen.findByText(/Pega o escribe algo/)).toBeInTheDocument();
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
