import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { handoff } from "@/lib/handoff";
import { renderWithIntl } from "@/tests/render";
import HttpStatus from "./http-status";

const detail = () => screen.getByTestId("status-detail");
const search = () => screen.getByRole("searchbox", { name: /^Buscar/ });

describe("HTTP status codes", () => {
  it("shows 200 first, the example 429 and searches by code or text", async () => {
    const { user } = renderWithIntl(<HttpStatus />);
    expect(detail()).toHaveTextContent("200");
    expect(detail()).toHaveTextContent("2xx · Éxito");
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(detail()).toHaveTextContent("429");
    expect(detail()).toHaveTextContent("4xx · Error del cliente");

    fireEvent.change(search(), { target: { value: "503" } });
    expect(detail()).toHaveTextContent("5xx · Error del servidor");
    fireEvent.change(search(), { target: { value: "zzzz" } });
    expect(screen.getByText("Ningún código coincide.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(search()).toHaveValue("");
  });

  it("filters by class and moves through the list with the keyboard", async () => {
    const { user } = renderWithIntl(<HttpStatus />);
    await user.click(screen.getByRole("radio", { name: "3xx" }));
    const list = screen.getByTestId("status-list");
    expect(
      within(list)
        .getAllByRole("button")
        .every((b) => b.textContent!.startsWith("3")),
    ).toBe(true);
    await user.click(within(list).getByRole("button", { name: /^301/ }));
    expect(detail()).toHaveTextContent("3xx · Redirección");

    await user.click(screen.getByRole("radio", { name: "1xx" }));
    search().focus();
    await user.keyboard("{ArrowDown}");
    const buttons = within(list).getAllByRole("button");
    expect(buttons[0]).toHaveFocus();
    expect(detail()).toHaveTextContent("1xx · Informativo");
    await user.keyboard("{ArrowDown}");
    expect(buttons[1]).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(buttons[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(buttons.at(-1)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(buttons[0]).toHaveFocus();
    await user.keyboard("x");
    search().focus();
    await user.keyboard("{ArrowUp}");
    expect(search()).toHaveFocus();
  });

  it("starts on a code handed off in the input", async () => {
    handoff.put("http-status", "404");
    renderWithIntl(<HttpStatus />);
    expect(screen.getByTestId("status-detail")).toHaveTextContent("404");
  });
});
