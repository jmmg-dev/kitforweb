import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl } from "@/tests/render";
import BcryptTool from "./bcrypt";

const SLOW = { timeout: 8000 };
const [hashPassword, checkPassword] = [0, 1].map((i) => () => screen.getAllByLabelText("Contraseña")[i]);

describe("bcrypt", () => {
  it("verifies the example and tells a wrong password apart", async () => {
    const { user } = renderWithIntl(<BcryptTool />);
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(await screen.findByText("La contraseña corresponde al hash", {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText("$2b$")).toBeInTheDocument();
    expect(screen.getByText("WDHsS2e05u6fibtdF4fGpO")).toBeInTheDocument();

    fireEvent.change(checkPassword(), { target: { value: "wrong" } });
    expect(await screen.findByText("La contraseña no coincide", {}, SLOW)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Hash bcrypt"), { target: { value: "$2b$xx" } });
    expect(await screen.findByText("No es un hash bcrypt válido.", {}, SLOW)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(hashPassword()).toHaveValue("");
  }, 20000);

  it("hashes a password with the chosen cost and refuses passwords over 72 bytes", async () => {
    const { user } = renderWithIntl(<BcryptTool />);
    screen.getByRole("slider", { name: "Coste" }).focus();
    await user.keyboard("{Home}");
    expect(screen.getByText(/4 · 2/)).toBeInTheDocument();
    fireEvent.change(hashPassword(), { target: { value: "secret" } });
    expect(await screen.findByTestId("bcrypt-hash", {}, SLOW)).toHaveTextContent(/^\$2[ab]\$04\$/);

    fireEvent.change(hashPassword(), { target: { value: "x".repeat(73) } });
    expect(
      screen.getByText("bcrypt solo procesa los primeros 72 bytes de la contraseña; el resto se ignora."),
    ).toBeInTheDocument();
    expect(await screen.findByText("La contraseña ocupa más de 72 bytes.", {}, SLOW)).toBeInTheDocument();
  }, 20000);
});
