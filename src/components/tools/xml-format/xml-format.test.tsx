import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { choose, editorValue, renderWithIntl } from "@/tests/render";
import XmlFormat from "./xml-format";

describe("XML Formatter", () => {
  it("formats the example, re-indents and minifies it", async () => {
    const { user } = renderWithIntl(<XmlFormat />);
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("output.xml")).toContain("\n  <soap:Body>"));
    await choose(user, "Sangría", "4 espacios");
    await waitFor(() => expect(editorValue("output.xml")).toContain("\n    <soap:Body>"));
    await user.click(screen.getByRole("radio", { name: "Minificar" }));
    await waitFor(() => expect(editorValue("output.min.xml")).not.toContain("\n"));
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
