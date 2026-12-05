import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkerTimeoutError } from "@/lib/worker-rpc";
import { encodeShareState } from "@/lib/utils/share/hash";
import { editorValue, renderWithIntl, setEditor, stubClipboard } from "@/tests/render";
import RegexTester from "./regex-tester";

const worker = vi.hoisted(() => ({ error: null as Error | null }));
vi.mock("@/lib/workers", async () => {
  const { runRegexTest } = await import("@/lib/utils/regex/tester");
  return {
    runRegexInWorker: vi.fn(async (req: Parameters<typeof runRegexTest>[0]) => {
      if (worker.error) throw worker.error;
      return runRegexTest(req);
    }),
  };
});

const pattern = () => screen.getByLabelText("Patrón", { selector: "input" });

describe("Regex tester", () => {
  it("tests the example line by line, explains it and shares a link", async () => {
    const { user } = renderWithIntl(<RegexTester />);
    const writeText = stubClipboard();
    expect(screen.getByText(/Pega o escribe algo/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByText("3 de 5 coinciden")).toBeInTheDocument();
    const matches = screen.getByRole("list", { name: "Resultados" });
    expect(within(matches).getAllByLabelText("✓")).toHaveLength(3);
    expect(within(matches).getAllByText("year")[0]).toBeInTheDocument();
    expect(screen.getByTestId("regex-explanation")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Texto completo" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/de 1 coinciden/));

    await user.click(screen.getByRole("button", { name: "Compartir" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("#"));
    expect(await screen.findByText("Enlace copiado")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(pattern()).toHaveValue("");
  });

  it("reads a shared link and splits pasted literals into pattern and flags", async () => {
    window.location.hash = encodeShareState({ source: "a+", flags: "g", text: "caaab" });
    renderWithIntl(<RegexTester />);
    expect(pattern()).toHaveValue("a+");
    expect(screen.getByLabelText("Flags")).toHaveValue("g");
    expect(editorValue("Casos de prueba")).toBe("caaab");
    expect(await screen.findByText("1 de 1 coinciden")).toBeInTheDocument();

    fireEvent.change(pattern(), { target: { value: "/B/i" } });
    fireEvent.change(screen.getByLabelText("Flags"), { target: { value: "gg x" } });
    expect(screen.getByLabelText("Flags")).toHaveValue("g");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("1 de 1 coinciden"));
  });

  it("reports invalid patterns and runaway regexes", async () => {
    renderWithIntl(<RegexTester />);
    setEditor("Casos de prueba", "aaaa");
    fireEvent.change(pattern(), { target: { value: "(" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Invalid regular expression|regular/i);

    worker.error = new WorkerTimeoutError();
    fireEvent.change(pattern(), { target: { value: "(a+)+$" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("La regex tardaba demasiado"));
    worker.error = new Error("boom");
    fireEvent.change(pattern(), { target: { value: "a" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Error: boom"));
    worker.error = null;
  });
});
