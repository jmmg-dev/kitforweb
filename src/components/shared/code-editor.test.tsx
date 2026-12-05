import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/tests/render";

describe("CodeEditor (lazy wrapper)", () => {
  it("shows a skeleton and then the real CodeMirror editor", async () => {
    const { CodeEditor } = await vi.importActual<typeof import("./code-editor")>("./code-editor");
    renderWithIntl(<CodeEditor value="hello" ariaLabel="Lazy" />);
    expect(await screen.findByTestId("code-editor")).toHaveTextContent("hello");
  });
});
