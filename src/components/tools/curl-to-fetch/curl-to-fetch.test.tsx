import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editorValue, renderWithIntl, setEditor } from "@/tests/render";
import CurlToFetch from "./curl-to-fetch";

describe("cURL ↔ fetch", () => {
  it("writes fetch, axios or Angular code", async () => {
    const { user } = renderWithIntl(<CurlToFetch />);
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("request.js")).toContain("await fetch("));
    await user.click(screen.getByRole("radio", { name: "axios" }));
    await waitFor(() => expect(editorValue("request.js")).toContain("axios"));
    await user.click(screen.getByRole("radio", { name: "Angular HttpClient" }));
    await waitFor(() => expect(editorValue("request.service.ts")).toContain("http.post("));
  });

  it("warns about -k and reports commands that are not cURL", async () => {
    renderWithIntl(<CurlToFetch />);
    setEditor("curl", "curl -k https://a.dev");
    expect(await screen.findByTestId("converter-warnings")).toHaveTextContent("--insecure");
    setEditor("curl", "wget https://a.dev");
    expect(await screen.findByRole("alert")).toHaveTextContent("El comando debe empezar por curl.");
  });

  it("reads code back into a cURL command", async () => {
    const { user } = renderWithIntl(<CurlToFetch />);
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("curl")).toContain("curl 'https://api.example.com/v1/orders"));
    setEditor("request.js", "fetch(`https://a.dev/${id}`)");
    expect(await screen.findByTestId("converter-warnings")).toHaveTextContent("(id)");
    setEditor("request.js", "console.log(1)");
    expect(await screen.findByRole("alert")).toHaveTextContent("El código no contiene ninguna llamada a fetch");
  });
});
