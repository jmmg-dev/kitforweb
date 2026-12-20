import { act, createEvent, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fileHandoff, handoff } from "@/lib/handoff";
import { navigation } from "@/tests/next-mocks";
import { renderWithIntl } from "@/tests/render";
import { AUTO_OPEN_MS, SmartDetector } from "./smart-detector";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln";
const TITLE = "Pega o arrastra contenido. La web identifica su formato y abre la herramienta adecuada.";
const area = () => screen.getByRole("textbox", { name: TITLE });
const status = () => screen.getByRole("status");
/** The tool choices (the only buttons with a pressed state). */
const choices = () => screen.getAllByRole("button").filter((b) => b.hasAttribute("aria-pressed"));
const paste = (target: Element | Document, text: string) => {
  const event = createEvent.paste(target, { clipboardData: { getData: () => text } });
  fireEvent(target, event);
  return event;
};
const drop = (file: File) =>
  fireEvent.drop(document.querySelector("section div.relative")!, {
    dataTransfer: { files: [file], types: ["Files"] },
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Smart detector", () => {
  it("offers the matching tools and hands over the content with its kind", async () => {
    const { user } = renderWithIntl(<SmartDetector />);
    expect(status()).toHaveTextContent("");
    expect(screen.getByText(/100% segura/)).toBeInTheDocument();
    expect(screen.queryByText(/ctrl/i)).toBeNull();
    fireEvent.change(area(), { target: { value: "CREATE TABLE a (id INT PRIMARY KEY);" } });
    expect(status()).toHaveTextContent(/^Parece/);
    expect(choices()).toHaveLength(2);
    expect(choices()[0]).toHaveAttribute("aria-pressed", "true");
    expect(choices()[1]).toHaveTextContent(/^o /);
    await user.click(choices()[0]);
    expect(navigation.router.push).toHaveBeenCalledTimes(1);
    expect(handoff.peek("sql-er")).toBe("CREATE TABLE a (id INT PRIMARY KEY);");
    expect(handoff.peekKind("sql-er")).toBe("sql-ddl");
    handoff.clear("sql-er");

    fireEvent.change(area(), { target: { value: "*/5 * * * *" } });
    expect(status()).toHaveTextContent("pero todavía no hay herramienta para ello");
    fireEvent.change(area(), { target: { value: "hello world" } });
    expect(status()).toHaveTextContent("No se ha reconocido el formato del contenido.");
  });

  it("counts down and opens the selected tool after the delay", () => {
    vi.useFakeTimers();
    renderWithIntl(<SmartDetector />);
    const event = paste(area(), JWT);
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByText("Abriendo Decodificador JWT en 3 s…")).toBeInTheDocument();
    wait(AUTO_OPEN_MS / 2);
    expect(navigation.router.push).not.toHaveBeenCalled();
    expect(screen.getByText(/en 2 s…/)).toBeInTheDocument();
    wait(AUTO_OPEN_MS);
    expect(navigation.router.push).toHaveBeenCalledWith("/es/decodificador-jwt");
    expect(handoff.peek("jwt-decoder")).toBe(JWT);
    expect(handoff.peekKind("jwt-decoder")).toBe("jwt");
    handoff.clear("jwt-decoder");

    expect(paste(area(), "   ").defaultPrevented).toBe(false);
  });

  it("follows the choice the user points at, and stays when asked", () => {
    vi.useFakeTimers();
    renderWithIntl(<SmartDetector />);
    fireEvent.change(area(), { target: { value: "CREATE TABLE a (id INT PRIMARY KEY);" } });
    fireEvent.mouseEnter(choices()[1]);
    expect(choices()[1]).toHaveAttribute("aria-pressed", "true");
    wait(AUTO_OPEN_MS + 100);
    expect(navigation.router.push).toHaveBeenCalledWith("/es/formatear-sql");
    handoff.clear("sql-formatter");
    vi.mocked(navigation.router.push).mockClear();

    fireEvent.change(area(), { target: { value: "a,b\n1,2\n3,4" } });
    fireEvent.click(screen.getByRole("button", { name: "Quedarme aquí" }));
    wait(AUTO_OPEN_MS * 2);
    expect(navigation.router.push).not.toHaveBeenCalled();
    expect(screen.queryByText(/Abriendo/)).not.toBeInTheDocument();
  });

  it("catches what is pasted anywhere on the page unless something editable has focus", () => {
    renderWithIntl(
      <>
        <SmartDetector />
        <input aria-label="other" />
      </>,
    );
    paste(document, "a,b\n1,2");
    expect(area()).toHaveValue("a,b\n1,2");
    expect(navigation.router.push).not.toHaveBeenCalled();

    screen.getByRole("textbox", { name: "other" }).focus();
    paste(document, "hello");
    expect(area()).toHaveValue("a,b\n1,2");
    (document.activeElement as HTMLElement).blur();
    paste(document, "  ");
    expect(area()).toHaveValue("a,b\n1,2");
  });

  it("sends a dropped image to the image tools as a file", async () => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:logo"), revokeObjectURL: vi.fn() }));
    const { user } = renderWithIntl(<SmartDetector />);
    drop(new File([new Uint8Array([137, 80, 78, 71, 0, 0])], "logo.png", { type: "image/png" }));
    expect(await screen.findByText("Es una imagen (logo.png):")).toBeInTheDocument();
    expect(choices().map((b) => b.textContent)).toEqual([
      expect.stringContaining("Generador de favicon"),
      expect.stringContaining("WebP"),
    ]);
    await user.click(choices()[0]);
    expect(navigation.router.push).toHaveBeenCalledWith("/es/generador-favicon");
    expect(fileHandoff.peek("favicon")?.name).toBe("logo.png");
    fileHandoff.clear("favicon");

    await user.click(screen.getByRole("button", { name: "Quitar archivo" }));
    expect(area()).toHaveValue("");
  });

  it("says a binary file cannot be opened, and reads text files as text", async () => {
    renderWithIntl(<SmartDetector />);
    drop(new File([new Uint8Array([37, 80, 68, 70, 0, 1, 2])], "doc.pdf", { type: "application/pdf" }));
    expect(await screen.findByText("doc.pdf no es un archivo de texto ni una imagen compatible.")).toBeInTheDocument();
    expect(choices()).toHaveLength(0);

    drop(new File(['{"a":1}'], "data.json", { type: "application/json" }));
    expect(await screen.findByText(/^Parece JSON/)).toBeInTheDocument();
    expect(area()).toHaveValue('{"a":1}');
  });

  it("hands a checksum to Hash with its kind", async () => {
    const { user } = renderWithIntl(<SmartDetector />);
    const sha = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";
    fireEvent.change(area(), { target: { value: sha } });
    await user.click(choices()[0]);
    expect(handoff.peekKind("hash")).toBe("hex-digest");
    handoff.clear("hash");
  });
});
