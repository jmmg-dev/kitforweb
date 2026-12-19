import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl, setEditor } from "@/tests/render";
import CaseConverter from "./case-converter";

describe("Case Converter", () => {
  it("shows every style and marks the current one", async () => {
    const { user } = renderWithIntl(<CaseConverter />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByTestId("case-camel")).toHaveTextContent("userFirstName");
    expect(screen.getByTestId("case-snake").closest("li")).toHaveTextContent("actual");
    setEditor("Identificadores", "\n  \nhello world");
    await waitFor(() => expect(screen.getByTestId("case-kebab")).toHaveTextContent("hello-world"));
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    await waitFor(() => expect(screen.queryByTestId("case-results")).not.toBeInTheDocument());
  });
});
