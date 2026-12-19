import { forceLinting } from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { statusStore } from "@/lib/status-store";
import { dropFile } from "@/tests/render";
import CodeEditorImpl from "./code-editor-impl";
import { FileDrop } from "./file-drop";

// The real CodeMirror editor (component tests use a textarea stand-in, see src/tests/next-mocks.tsx).
const content = (label: string) => screen.getByRole("textbox", { name: label });
const viewOf = (label: string) => EditorView.findFromDOM(content(label))!;

describe("dropping files on the editor", () => {
  it("replaces the text with a dropped file, ignoring binary ones", async () => {
    const onChange = vi.fn();
    const { container } = render(<CodeEditorImpl value="old" onChange={onChange} ariaLabel="Drop" />);
    dropFile(content("Drop"), new File(["\u0000\u0001\u0002"], "a.bin"));
    dropFile(content("Drop"), new File(["new text"], "a.txt"));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("new text"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(within(container).getByTestId("code-editor")).toHaveTextContent("new text");
  });

  it("takes no files when read-only, and leaves them to a drop zone around it", async () => {
    render(<CodeEditorImpl value="old" ariaLabel="Read" readOnly />);
    dropFile(content("Read"), new File(["new"], "a.txt"));
    const onText = vi.fn();
    render(
      <FileDrop onText={onText}>
        <CodeEditorImpl value="old" ariaLabel="Inside" />
      </FileDrop>,
    );
    dropFile(content("Inside"), new File(["new"], "a.txt"));
    await waitFor(() => expect(onText).toHaveBeenCalledWith("new", expect.any(File)));
    expect(viewOf("Read").state.doc.toString()).toBe("old");
    expect(viewOf("Inside").state.doc.toString()).toBe("old");
  });
});

describe("CodeEditor (CodeMirror)", () => {
  it("shows the value, reports edits and follows external changes", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CodeEditorImpl value='{"a": 1}' onChange={onChange} ariaLabel="JSON" language="json" />,
    );
    expect(screen.getByTestId("code-editor")).toHaveTextContent('{"a": 1}');
    const view = viewOf("JSON");

    act(() => view.dispatch({ changes: { from: view.state.doc.length, insert: "\n" } }));
    expect(onChange).toHaveBeenLastCalledWith('{"a": 1}\n');

    rerender(<CodeEditorImpl value="replaced" onChange={onChange} ariaLabel="JSON" language="json" />);
    expect(view.state.doc.toString()).toBe("replaced");
    rerender(<CodeEditorImpl value="replaced" onChange={onChange} ariaLabel="JSON" language="json" />);
  });

  it("switches language, read-only mode and line wrapping", async () => {
    const { rerender } = render(
      <CodeEditorImpl value="SELECT 1" ariaLabel="SQL" placeholder="Type SQL" language="sql" />,
    );
    const view = viewOf("SQL");
    for (const language of [
      "javascript",
      "typescript",
      "jsx",
      "tsx",
      "css",
      "html",
      "xml",
      "yaml",
      "markdown",
      "plain",
    ] as const) {
      rerender(<CodeEditorImpl value="SELECT 1" ariaLabel="SQL" language={language} />);
    }
    await waitFor(() => expect(view.state.facet(EditorView.editable)).toBe(true));
    rerender(<CodeEditorImpl value="SELECT 1" ariaLabel="SQL" language="plain" readOnly lineWrapping />);
    expect(view.state.readOnly).toBe(true);
    expect(view.state.facet(EditorView.editable)).toBe(false);
    expect(view.contentDOM.classList.contains("cm-lineWrapping")).toBe(true);
  });

  it("underlines diagnostics, clamped to the document", async () => {
    render(
      <CodeEditorImpl
        value="abc"
        ariaLabel="Diag"
        diagnostics={[
          { from: -5, to: 2, message: "first" },
          { from: 1, to: 99, message: "second", severity: "warning" },
        ]}
      />,
    );
    const view = viewOf("Diag");
    forceLinting(view);
    await waitFor(() => expect(view.dom.querySelectorAll(".cm-lintRange").length).toBeGreaterThan(0));
    expect(view.dom.querySelector(".cm-lintRange-warning")).not.toBeNull();
  });

  it("publishes the cursor position, size and detected type while focused", async () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<CodeEditorImpl value={'{"a": "é"}'} ariaLabel="Status" />);
      const view = viewOf("Status");
      vi.spyOn(view, "hasFocus", "get").mockReturnValue(true);
      act(() => view.dispatch({ selection: { anchor: 3 } }));
      act(() => view.dispatch({ selection: { anchor: 4 } }));
      act(() => vi.advanceTimersByTime(150));
      expect(statusStore.getSnapshot()).toEqual({ line: 1, column: 5, chars: 10, bytes: 11, kind: "json" });

      act(() => view.dispatch({ changes: { from: 0, insert: "x".repeat(200_000) } }));
      act(() => vi.advanceTimersByTime(150));
      expect(statusStore.getSnapshot()?.kind).toBeNull();
      unmount();
    } finally {
      vi.useRealTimers();
      statusStore.set(null);
    }
  });

  it("does not publish anything when reporting is off", () => {
    vi.useFakeTimers();
    try {
      render(<CodeEditorImpl value="hi" ariaLabel="Quiet" reportStatus={false} />);
      const view = viewOf("Quiet");
      vi.spyOn(view, "hasFocus", "get").mockReturnValue(true);
      act(() => view.dispatch({ selection: { anchor: 1 } }));
      act(() => vi.advanceTimersByTime(150));
      expect(statusStore.getSnapshot()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
