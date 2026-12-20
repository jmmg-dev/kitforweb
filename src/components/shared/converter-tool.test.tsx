import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ConvertResult } from "@/lib/utils/convert/result";
import { editorValue, renderWithIntl, setEditor } from "@/tests/render";
import { ConverterTool, type ConverterToolProps } from "./converter-tool";

const ONE_WAY: ConverterToolProps["directions"] = [{ input: { label: "in.txt" }, output: { label: "out.txt" } }];
const upper = (input: string): ConvertResult => ({ ok: true, output: input.toUpperCase() });

const renderTool = (props: Partial<ConverterToolProps> = {}) =>
  renderWithIntl(
    <ConverterTool toolId="base64" directions={ONE_WAY} convert={upper} example="hello" debounce={0} {...props} />,
  );

describe("ConverterTool", () => {
  it("shows the options of the result in its panel, apart from the action bar", () => {
    renderTool({ toolbar: <button>source</button>, outputOptions: <button>indent</button> });
    const toolbar = screen.getByRole("toolbar");
    const output = screen.getByRole("region", { name: "out.txt" });
    expect(within(toolbar).getByRole("button", { name: "source" })).toBeInTheDocument();
    expect(within(toolbar).queryByRole("button", { name: "indent" })).toBeNull();
    expect(within(output).getByRole("button", { name: "indent" })).toBeInTheDocument();
  });

  it("loads the example, reuses a one-way result as the input and clears it", async () => {
    const { user } = renderTool({ example: () => Promise.resolve("loaded") });
    expect(screen.queryByRole("button", { name: "Intercambiar" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("out.txt")).toBe("LOADED"));
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(editorValue("in.txt")).toBe("LOADED");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(editorValue("in.txt")).toBe("");
  });

  it("reports a conversion that throws or rejects instead of breaking the page", async () => {
    const convert = (input: string): ConvertResult | Promise<ConvertResult> => {
      if (input === "reject") return Promise.reject(new Error("worker failed"));
      throw new Error("bad input");
    };
    renderTool({ convert });
    setEditor("in.txt", "throw");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("bad input"));
    setEditor("in.txt", "reject");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("worker failed"));
  });

  it("lists the notes of the result above it", async () => {
    renderTool({ convert: () => ({ ok: true, output: "x", notes: ["2 rows", "3 columns"] }) });
    setEditor("in.txt", "a");
    expect(await screen.findByText("2 rows · 3 columns")).toBeInTheDocument();
  });
});
