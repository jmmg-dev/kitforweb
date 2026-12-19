import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl } from "@/tests/render";
import PasswordGenerator from "./password-generator";

const passwords = () =>
  within(screen.getByTestId("password-list"))
    .getAllByRole("listitem")
    .map((li) => li.textContent!);

describe("Password generator", () => {
  it("generates strong passwords and follows every option", async () => {
    const { user } = renderWithIntl(<PasswordGenerator />);
    expect(passwords()).toHaveLength(5);
    expect(passwords()[0]).toHaveLength(20);
    expect(screen.getByText("Muy fuerte")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(screen.getByTestId("pw-length")).toHaveTextContent("24");
    expect(passwords().join("")).not.toMatch(/[0O1lI]/);

    for (const set of ["A–Z", "0–9", "!@#$"]) await user.click(screen.getByRole("switch", { name: set }));
    expect(passwords()[0]).toMatch(/^[a-z]+$/);
    screen.getByRole("slider", { name: "Longitud" }).focus();
    await user.keyboard("{Home}");
    expect(screen.getByText("Débil")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Cuántas"), { target: { value: "2" } });
    expect(passwords()).toHaveLength(2);

    const before = passwords();
    await user.click(screen.getByRole("button", { name: "Regenerar" }));
    expect(passwords()).not.toEqual(before);
    await user.click(screen.getByRole("button", { name: "Limpiar" }));

    await user.click(screen.getByRole("switch", { name: "a–z" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Selecciona al menos un conjunto de caracteres.");
  });

  it("generates .env secrets in each format", async () => {
    const { user } = renderWithIntl(<PasswordGenerator />);
    await user.click(screen.getByRole("radio", { name: "Secreto para .env" }));
    expect(screen.getByText("256 bits de entropía")).toBeInTheDocument();
    expect(screen.getByTestId("secret-value").textContent).toMatch(/^[0-9a-f]{64}$/);
    expect(screen.getByTestId("env-line").textContent).toMatch(/^SECRET_KEY=[0-9a-f]{64}$/);

    fireEvent.change(screen.getByLabelText("Bytes"), { target: { value: "16" } });
    await user.click(screen.getByRole("radio", { name: "base64url" }));
    expect(screen.getByTestId("secret-value").textContent).toMatch(/^[\w-]{22}$/);
    await user.click(screen.getByRole("radio", { name: "base64" }));
    expect(screen.getByTestId("secret-value").textContent).toMatch(/^[\w+/]{22}==$/);
    fireEvent.change(screen.getByLabelText("Nombre de la variable"), { target: { value: " " } });
    expect(screen.getByTestId("env-line").textContent).toMatch(/^SECRET_KEY=/);
    fireEvent.change(screen.getByLabelText("Nombre de la variable"), { target: { value: "JWT_SECRET" } });
    expect(screen.getByTestId("env-line").textContent).toMatch(/^JWT_SECRET=/);
    fireEvent.change(screen.getByLabelText("Bytes"), { target: { value: "" } });
    expect(screen.getByText("256 bits de entropía")).toBeInTheDocument();
  });
});
