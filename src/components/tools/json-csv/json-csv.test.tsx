import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { choose, editorValue, renderWithIntl, setEditor } from "@/tests/render";
import JsonCsv from "./json-csv";

describe("JSON ↔ CSV", () => {
  it("converts JSON to CSV with the chosen separator", async () => {
    const { user } = renderWithIntl(<JsonCsv />);
    setEditor("input.json", '[{"a":1,"b":{"c":"x"}}]');
    await waitFor(() => expect(editorValue("output.csv")).toBe("a,b.c\n1,x"));
    await choose(user, "Separador", "Punto y coma ;");
    await waitFor(() => expect(editorValue("output.csv")).toBe("a;b.c\n1;x"));
    expect(screen.getByText("JSON → CSV")).toBeInTheDocument();
  });

  it("converts CSV back to JSON after swapping", async () => {
    const { user } = renderWithIntl(<JsonCsv />);
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.getByText("CSV → JSON")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("output.json")).toContain('"product": "Keyboard"'));
  });
});
