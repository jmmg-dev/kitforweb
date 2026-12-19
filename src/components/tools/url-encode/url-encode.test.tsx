import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { handoff } from "@/lib/handoff";
import { editorValue, renderWithIntl, setEditor } from "@/tests/render";
import UrlEncode from "./url-encode";

describe("URL encode", () => {
  it("encodes the example three ways and swaps to decoding", async () => {
    const { user } = renderWithIntl(<UrlEncode />);
    expect(screen.getByText(/Introduce contenido en el editor/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(screen.getByTestId("encoded-component")).toHaveTextContent(/^https%3A%2F%2F/));
    expect(screen.getByTestId("encoded-uri")).toHaveTextContent("https://example.com/b%C3%BAsqueda?q=caf%C3%A9");
    expect(screen.getByTestId("encoded-form")).toHaveTextContent("con+leche");

    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.getByRole("radio", { name: "Decodificar" })).toBeChecked();
    await waitFor(() => expect(editorValue("Texto")).toContain("café con leche"));
  });

  it("decodes, with + as a space, and reports malformed input", async () => {
    const { user } = renderWithIntl(<UrlEncode />);
    await user.click(screen.getByRole("radio", { name: "Decodificar" }));
    setEditor("Codificado", "a+b%20c");
    await waitFor(() => expect(editorValue("Texto")).toBe("a+b c"));
    await user.click(screen.getByRole("switch", { name: "+ es un espacio" }));
    await waitFor(() => expect(editorValue("Texto")).toBe("a b c"));

    setEditor("Codificado", "100%");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.getByRole("radio", { name: "Codificar" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(editorValue("Texto")).toBe("");
  });

  it("remembers the mode, unless the smart detector brings other content", async () => {
    const { user, unmount } = renderWithIntl(<UrlEncode />);
    await user.click(screen.getByRole("radio", { name: "Decodificar" }));
    await waitFor(() => expect(localStorage.getItem("kfw:input:url-encode:mode")).toContain("decode"));
    unmount();
    const again = renderWithIntl(<UrlEncode />);
    await waitFor(() => expect(screen.getByRole("radio", { name: "Decodificar" })).toBeChecked());
    again.unmount();
    handoff.put("url-encode", "plain text");
    renderWithIntl(<UrlEncode />);
    expect(screen.getByRole("radio", { name: "Codificar" })).toBeChecked();
  });
});
