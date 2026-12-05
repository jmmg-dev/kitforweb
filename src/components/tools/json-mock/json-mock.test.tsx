import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editorValue, renderWithIntl } from "@/tests/render";
import JsonMock from "./json-mock";

describe("JSON Mock Generator", () => {
  it("generates the chosen number of records, reproducibly by seed", async () => {
    const { user } = renderWithIntl(<JsonMock />);
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(JSON.parse(editorValue("mock.json"))).toHaveLength(5));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Registros" }), { target: { value: "2" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Semilla" }), { target: { value: "7" } });
    await waitFor(() => expect(JSON.parse(editorValue("mock.json"))).toHaveLength(2));
    const first = editorValue("mock.json");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Semilla" }), { target: { value: "" } });
    expect(screen.getByRole("spinbutton", { name: "Semilla" })).toHaveValue(0);
    await user.click(screen.getByRole("button", { name: "Regenerar" }));
    await waitFor(() => expect(editorValue("mock.json")).not.toBe(first));
  });
});
