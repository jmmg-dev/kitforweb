import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl, setEditor } from "@/tests/render";
import JwtDecoder from "./jwt-decoder";

const b64url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const token = (payload: unknown, header: unknown = { alg: "HS256", typ: "JWT" }, signature = "c2ln") =>
  `${b64url(header)}.${b64url(payload)}.${signature}`;

describe("JWT decoder", () => {
  it("decodes the example and verifies its signature", async () => {
    const { user } = renderWithIntl(<JwtDecoder />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    expect(screen.getByText("HS256")).toBeInTheDocument();
    expect(screen.getByText("JWT")).toBeInTheDocument();
    expect(screen.getByText(/Válido · caduca/)).toBeInTheDocument();
    expect(screen.getByText(/"name": "Ada Lovelace"/)).toBeInTheDocument();
    expect(screen.getByText("emitido", { exact: false })).toBeInTheDocument();

    const key = screen.getByLabelText("Secreto (para verificar la firma)");
    fireEvent.change(key, { target: { value: "wrong" } });
    expect(await screen.findByText("La firma no es válida para esta clave")).toBeInTheDocument();
    fireEvent.change(key, { target: { value: "kitforweb-secret" } });
    expect(await screen.findByText("Firma verificada")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(key).toHaveValue("");
  });

  it("shows the expiry status of each kind of token", async () => {
    renderWithIntl(<JwtDecoder />);
    setEditor("Token codificado", token({ exp: 1 }));
    expect(screen.getByText(/Caducado/)).toBeInTheDocument();
    setEditor("Token codificado", token({ nbf: 4102444800 }));
    expect(screen.getByText("Aún no es válido (nbf)")).toBeInTheDocument();
    setEditor("Token codificado", token({ sub: "1" }, { alg: "none" }, ""));
    expect(screen.getByText("Sin caducidad (exp)")).toBeInTheDocument();
    expect(screen.getByText("Token sin firmar")).toBeInTheDocument();
    setEditor("Token codificado", token({ iat: 1735689600000 }));
    expect(screen.getByRole("note")).toHaveTextContent("«iat» parece estar expresado en milisegundos");
  });

  it("asks for a public key for asymmetric tokens and reports bad keys", async () => {
    renderWithIntl(<JwtDecoder />);
    setEditor("Token codificado", token({ sub: "1" }, { alg: "RS256" }));
    const key = screen.getByLabelText("Clave pública, certificado o JWK (para verificar la firma)");
    fireEvent.change(key, { target: { value: "not a key" } });
    expect(await screen.findByText("No se ha podido leer la clave para este algoritmo")).toBeInTheDocument();
  });

  it("explains tokens that cannot be decoded", async () => {
    renderWithIntl(<JwtDecoder />);
    const cases: [string, RegExp][] = [
      ["abc", /3 partes separadas por puntos/],
      ["a.b.c.d.e", /El token es un JWE/],
      ["!!.e30.x", /La cabecera no es un JSON válido/],
      [`${b64url({ alg: "HS256" })}.!!.x`, /El payload no es Base64URL válido/],
    ];
    for (const [text, message] of cases) {
      setEditor("Token codificado", text);
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(message));
    }
  });
});
