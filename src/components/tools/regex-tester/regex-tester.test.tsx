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
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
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
    // The literal was split: its "i" was in the flags field, so writing "g" there replaces it.
    expect(pattern()).toHaveValue("B");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("0 de 1 coinciden"));
  });

  it("splits a pasted literal at once", () => {
    renderWithIntl(<RegexTester />);
    const flags = screen.getByLabelText("Flags");
    fireEvent.input(pattern(), { target: { value: "/a+/gi" }, inputType: "insertFromPaste" });
    expect(pattern()).toHaveValue("a+");
    expect(flags).toHaveValue("gi");
    // Anything else pasted stays as it is
    fireEvent.input(pattern(), { target: { value: "b+" }, inputType: "insertFromPaste" });
    expect(pattern()).toHaveValue("b+");
    expect(flags).toHaveValue("gi");
  });

  it("splits a typed literal on blur and remembers its flags", async () => {
    const { unmount } = renderWithIntl(<RegexTester />);
    fireEvent.change(pattern(), { target: { value: "/c/m" } });
    expect(pattern()).toHaveValue("/c/m");
    fireEvent.blur(pattern());
    expect(pattern()).toHaveValue("c");
    expect(screen.getByLabelText("Flags")).toHaveValue("m");

    // The flags are remembered with the pattern
    await waitFor(() => expect(localStorage.getItem("kfw:input:regex-tester:flags")).toContain("m"));
    unmount();
    const again = renderWithIntl(<RegexTester />);
    expect(pattern()).toHaveValue("c");
    expect(screen.getByLabelText("Flags")).toHaveValue("m");
    await again.user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByLabelText("Flags")).toHaveValue("");
  });

  it("names each group by its position when two of them match the same text", async () => {
    renderWithIntl(<RegexTester />);
    fireEvent.change(pattern(), { target: { value: "(?<month>\\d\\d)-(?<day>\\d\\d)(x)?" } });
    setEditor("Casos de prueba", "01-01");
    const matches = await screen.findByRole("list", { name: "Resultados" });
    await waitFor(() => expect(within(matches).getByText("day")).toBeInTheDocument());
    expect(within(matches).getAllByText("month")).toHaveLength(1);
    expect(within(matches).getByText("$3")).toBeInTheDocument();
  });

  it("reports invalid patterns and runaway regexes", async () => {
    renderWithIntl(<RegexTester />);
    setEditor("Casos de prueba", "aaaa");
    fireEvent.change(pattern(), { target: { value: "(" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Invalid regular expression|regular/i);

    worker.error = new WorkerTimeoutError();
    fireEvent.change(pattern(), { target: { value: "(a+)+$" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Ejecución detenida"));
    worker.error = new Error("boom");
    fireEvent.change(pattern(), { target: { value: "a" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Error: boom"));
    worker.error = null;
  });
});
