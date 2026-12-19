import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { choose, editorValue, renderWithIntl, setEditor } from "@/tests/render";
import SqlFormatter from "./sql-formatter";

describe("SQL Formatter", () => {
  it("formats with the chosen dialect, keyword case and indentation", async () => {
    const { user } = renderWithIntl(<SqlFormatter />);
    setEditor("query.sql", "select a from t where b = 1");
    await waitFor(() => expect(editorValue("formatted.sql")).toBe("SELECT\n  a\nFROM\n  t\nWHERE\n  b = 1"));
    await choose(user, "Palabras clave", "select");
    await waitFor(() => expect(editorValue("formatted.sql")).toContain("select\n  a"));
    await choose(user, "Sangría", "4 espacios");
    await waitFor(() => expect(editorValue("formatted.sql")).toContain("select\n    a"));
    await choose(user, "Dialecto", "MySQL");
    await choose(user, "Palabras clave", "Como están");
    await user.click(screen.getByRole("radio", { name: "Una línea" }));
    await waitFor(() => expect(editorValue("query.min.sql")).toBe("select a from t where b = 1"));
  });

  it("reports a /* comment that is never closed, in both modes", async () => {
    const { user } = renderWithIntl(<SqlFormatter />);
    setEditor("query.sql", "SELECT 1 /* open");
    expect(
      await screen.findByText(/Comentario sin cerrar: falta el \*\/ correspondiente a este \/\*/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Una línea" }));
    expect(await screen.findByText(/Comentario sin cerrar/)).toBeInTheDocument();
  });
});
