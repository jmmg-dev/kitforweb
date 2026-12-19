import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { handoff } from "@/lib/handoff";
import { navigation } from "@/tests/next-mocks";
import { choose, renderWithIntl, setEditor } from "@/tests/render";
import JwtGenerator from "./jwt-generator";

const SLOW = { timeout: 8000 };
const claims = (token: string) => JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));

describe("JWT generator", () => {
  it("signs the example with HS256 and opens it in the decoder", async () => {
    const { user } = renderWithIntl(<JwtGenerator />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    const token = await screen.findByTestId("jwt-token");
    await waitFor(() => expect(token.textContent).toMatch(/^eyJ[\w-]+\.\s*[\w-]+\.\s*[\w-]+$/));
    const payload = claims(token.textContent!.replace(/\s/g, ""));
    expect(payload).toMatchObject({ name: "Ada Lovelace" });
    expect(payload.exp - payload.iat).toBe(3600);

    await user.click(screen.getByRole("switch", { name: "iat" }));
    fireEvent.change(screen.getByLabelText("exp (min)"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("kid"), { target: { value: "k1" } });
    await waitFor(() =>
      expect(Object.keys(claims(screen.getByTestId("jwt-token").textContent!.replace(/\s/g, "")))).toEqual([
        "sub",
        "name",
        "role",
      ]),
    );

    await user.click(screen.getByRole("button", { name: "Abrir en el decodificador JWT" }));
    expect(navigation.router.push).toHaveBeenCalledWith("/es/decodificador-jwt");
    expect(handoff.peek("jwt-decoder")).toMatch(/^eyJ/);
    handoff.clear("jwt-decoder");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByLabelText("Secreto")).toHaveValue("");
  });

  it("reports bad payloads, missing secrets and unusable keys", async () => {
    const { user } = renderWithIntl(<JwtGenerator />);
    setEditor("Payload (JSON)", "[1]");
    fireEvent.change(screen.getByLabelText("Secreto"), { target: { value: "s" } });
    expect(await screen.findByText("El payload debe ser un objeto JSON válido.")).toBeInTheDocument();
    setEditor("Payload (JSON)", '{"a": 1}');
    fireEvent.change(screen.getByLabelText("Secreto"), { target: { value: "" } });
    expect(await screen.findByText("Introduce un secreto para firmar el token.")).toBeInTheDocument();

    await choose(user, "Algoritmo", "ES256");
    fireEvent.change(screen.getByLabelText("Clave privada (PEM PKCS#8 o JWK)"), { target: { value: "nope" } });
    expect(await screen.findByText("La clave no es compatible con el algoritmo seleccionado.")).toBeInTheDocument();
  });

  it("generates a secret and a demo key pair", async () => {
    const { user } = renderWithIntl(<JwtGenerator />);
    setEditor("Payload (JSON)", '{"a": 1}');
    await user.click(screen.getByRole("button", { name: "Generar secreto" }));
    await waitFor(() => expect((screen.getByLabelText("Secreto") as HTMLTextAreaElement).value).not.toBe(""));
    await waitFor(() => expect(screen.getByTestId("jwt-token").textContent).toMatch(/^eyJ/));

    await choose(user, "Algoritmo", "ES256");
    await user.click(screen.getByRole("button", { name: "Generar par de claves" }));
    await waitFor(() => expect(screen.getByText("Clave pública")).toBeInTheDocument(), SLOW);
    expect((screen.getByLabelText("Clave privada (PEM PKCS#8 o JWK)") as HTMLTextAreaElement).value).toContain(
      "PRIVATE KEY",
    );
  });
});
