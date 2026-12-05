import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { dropFile, renderWithIntl, stubClipboard } from "@/tests/render";
import { GithubIcon, LinkedinIcon } from "./brand-icons";
import { CodeCopyButton, CopyButton } from "./copy-button";
import { DonateButton } from "./donate-button";
import { FileDrop, FileOpenButton } from "./file-drop";
import { ImageDrop } from "./image-drop";
import { InfoDialog } from "./info-dialog";
import { Logo } from "./logo";
import { RegexExplanation } from "./regex-explanation";
import { RegexMatches } from "./regex-matches";
import { SplitPane } from "./split-pane";
import { ToolWorkspace } from "../tools/tool-workspace";

vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => `donate.${key}` }));

const drag = (target: Element, types: string[]) => fireEvent.dragOver(target, { dataTransfer: { types, files: [] } });

describe("FileDrop and FileOpenButton", () => {
  it("reads a dropped or picked file as text and highlights while dragging files", async () => {
    const onText = vi.fn();
    renderWithIntl(
      <FileDrop onText={onText}>
        <p>zone</p>
        <FileOpenButton onText={onText} />
      </FileDrop>,
    );
    const zone = screen.getByText("zone").parentElement!;
    drag(zone, ["text/plain"]);
    expect(zone.querySelector(".border-dashed")).toBeNull();
    drag(zone, ["Files"]);
    expect(zone.querySelector(".border-dashed")).not.toBeNull();
    fireEvent.dragLeave(zone);
    expect(zone.querySelector(".border-dashed")).toBeNull();
    dropFile(zone, new File(["dropped"], "a.txt"));
    await waitFor(() => expect(onText).toHaveBeenCalledWith("dropped", expect.any(File)));
    fireEvent.drop(zone, { dataTransfer: { types: ["Files"], files: [] } });

    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = vi.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "Abrir archivo" }));
    expect(click).toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [] } });
    fireEvent.change(input, { target: { files: [new File(["picked"], "b.txt")] } });
    await waitFor(() => expect(onText).toHaveBeenLastCalledWith("picked", expect.any(File)));
  });
});

describe("ImageDrop", () => {
  it("passes one file, or all of them when multiple", () => {
    const onFile = vi.fn();
    const { rerender } = render(<ImageDrop onFile={onFile} label="Pick" hint="PNG or JPEG" />);
    expect(screen.getByText("PNG or JPEG")).toBeInTheDocument();
    const zone = screen.getByRole("button", { name: "Pick" }).parentElement!;
    drag(zone, ["text/plain"]);
    drag(zone, ["Files"]);
    expect(zone).toHaveClass("border-primary");
    fireEvent.dragLeave(zone);
    expect(zone).not.toHaveClass("border-primary");
    const files = [new File(["a"], "a.png"), new File(["b"], "b.png")];
    fireEvent.drop(zone, { dataTransfer: { types: ["Files"], files } });
    expect(onFile).toHaveBeenLastCalledWith([files[0]]);

    rerender(
      <ImageDrop onFile={onFile} label="Pick" multiple>
        <span>custom</span>
      </ImageDrop>,
    );
    expect(screen.getByText("custom")).toBeInTheDocument();
    const input = screen.getByTestId("image-input") as HTMLInputElement;
    const click = vi.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "Pick" }));
    expect(click).toHaveBeenCalled();
    fireEvent.change(input, { target: { files } });
    expect(onFile).toHaveBeenLastCalledWith(files);
    onFile.mockClear();
    fireEvent.change(input, { target: { files: [] } });
    expect(onFile).not.toHaveBeenCalled();
  });
});

describe("InfoDialog", () => {
  it("opens a native dialog and closes it from the backdrop", () => {
    const showModal = vi.fn();
    const close = vi.fn();
    Object.assign(HTMLDialogElement.prototype, { showModal, close });
    render(
      <InfoDialog label="Read more" title="Guide" closeLabel="Close">
        <p>Long text</p>
      </InfoDialog>,
    );
    expect(screen.getByText("Long text")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Read more", hidden: true }));
    expect(showModal).toHaveBeenCalled();
    fireEvent.click(screen.getByText("Long text"));
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector("dialog")!);
    expect(close).toHaveBeenCalled();
  });
});

describe("Brand pieces", () => {
  it("draws the logo, the brand icons and the Ko-fi link", async () => {
    const { rerender } = render(<Logo />);
    expect(screen.getByRole("img", { name: "kitforweb" })).toBeInTheDocument();
    expect(document.querySelector(".kfw-logo-blink")).toBeNull();
    rerender(<Logo blink />);
    expect(document.querySelector(".kfw-logo-blink")).not.toBeNull();

    rerender(
      <>
        <GithubIcon data-testid="gh" />
        <LinkedinIcon data-testid="in" />
      </>,
    );
    expect(screen.getByTestId("gh").tagName).toBe("svg");
    expect(screen.getByTestId("in").tagName).toBe("svg");

    rerender(await DonateButton({ className: "extra" }));
    const link = screen.getByRole("link", { name: "donate.button" });
    expect(link).toHaveAttribute("href", "https://ko-fi.com/kitforweb");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveClass("extra");
  });
});

describe("ToolWorkspace", () => {
  it("loads the tool lazily behind a skeleton", async () => {
    renderWithIntl(<ToolWorkspace toolId="uuid" />);
    expect(screen.getByTestId("tool-workspace")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Regenerar" })).toBeInTheDocument();
  });
});

describe("SplitPane", () => {
  it("stacks the panels on small screens", () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ ...matchMedia(query), matches: false })) as typeof window.matchMedia;
    try {
      render(<SplitPane start={<p>left</p>} end={<p>right</p>} />);
      expect(screen.getByText("left").parentElement!.parentElement).toHaveClass("flex-col");
    } finally {
      window.matchMedia = matchMedia;
    }
  });
});

describe("CopyButton", () => {
  it("copies text or what a function returns, says so for a moment, and hides when empty", async () => {
    vi.useFakeTimers();
    try {
      const { rerender } = renderWithIntl(<CopyButton text="hello" />);
      const writeText = stubClipboard();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: /Copiar/ })));
      expect(writeText).toHaveBeenCalledWith("hello");
      expect(screen.getByRole("button")).toHaveTextContent("Copiado");
      act(() => vi.advanceTimersByTime(1600));
      expect(screen.getByRole("button")).toHaveTextContent("Copiar");

      rerender(<CopyButton text={() => "lazy"} size="icon-sm" />);
      const icon = screen.getByRole("button", { name: "Copiar" });
      await act(async () => fireEvent.click(icon));
      expect(writeText).toHaveBeenLastCalledWith("lazy");
      expect(icon).toHaveAttribute("title", "Copiado");

      rerender(<CodeCopyButton text="code" name="input.json" />);
      expect(screen.getByRole("button", { name: "Copiar input.json" })).toBeInTheDocument();
      rerender(<CopyButton text="   " />);
      expect(screen.queryByRole("button")).not.toBeInTheDocument();

      stubClipboard(true);
      rerender(<CopyButton text="denied" label="Copy it" />);
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy it" })));
      expect(screen.getByRole("button")).toHaveTextContent("Copy it");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("RegexExplanation and RegexMatches", () => {
  it("explains every kind of node with its quantifier", () => {
    renderWithIntl(
      <RegexExplanation
        nodes={[
          { id: "1", type: "charset", chars: "abc", negate: true },
          { id: "2", type: "group", capture: false, children: [{ id: "3", type: "digit" }] },
          { id: "4", type: "group", capture: true, children: [] },
          { id: "5", type: "raw", source: "(?=x)", quantifier: { min: 1, max: null, lazy: true } },
        ]}
      />,
    );
    const list = screen.getByTestId("regex-explanation");
    expect(list).toHaveTextContent("Cualquier carácter excepto: abc");
    expect(list).toHaveTextContent("Grupo (sin capturar)");
    expect(list).toHaveTextContent("Grupo de captura");
    expect(list).toHaveTextContent("Construcción avanzada: (?=x) — una o más veces (lo menos posible)");
  });

  it("says when there is nothing to explain", () => {
    renderWithIntl(<RegexExplanation nodes={[]} />);
    expect(screen.getByText("Todavía no hay nada que explicar.")).toBeInTheDocument();
  });

  it("marks empty lines and groups that did not take part", () => {
    render(
      <RegexMatches
        label="Matches"
        lines={[
          { line: "", matched: false, matches: [] },
          { line: "ab", matched: true, matches: [{ index: 0, end: 2, text: "ab", groups: ["a", undefined] }] },
        ]}
      />,
    );
    expect(screen.getByText("∅")).toBeInTheDocument();
    expect(screen.getByText("$1")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
