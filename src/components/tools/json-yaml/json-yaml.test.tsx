import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { choose, editorValue, renderWithIntl, setEditor } from "@/tests/render";
import { handoff } from "@/lib/handoff";
import JsonYaml from "./json-yaml";

describe("JSON ↔ YAML", () => {
  it("converts both ways with the chosen indentation", async () => {
    const { user } = renderWithIntl(<JsonYaml />);
    setEditor("input.json", '{"a":{"b":1}}');
    await waitFor(() => expect(editorValue("output.yaml")).toBe("a:\n  b: 1\n"));
    await choose(user, "Sangría", "4 espacios");
    await waitFor(() => expect(editorValue("output.yaml")).toBe("a:\n    b: 1\n"));
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    await waitFor(() => expect(JSON.parse(editorValue("output.json"))).toEqual({ a: { b: 1 } }));
    expect(screen.getByText("YAML → JSON")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("output.json")).toContain('"image": "nginx:1.27"'));
  });

  it("opens YAML from the smart detector in the YAML → JSON direction", async () => {
    handoff.put("json-yaml", ["name: kitforweb", "local: true", ""].join("\n"), "yaml");
    renderWithIntl(<JsonYaml />);
    expect(screen.getByText("YAML → JSON")).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(editorValue("output.json"))).toEqual({ name: "kitforweb", local: true }));
  });

  it("reports JSON errors translated", async () => {
    renderWithIntl(<JsonYaml />);
    setEditor("input.json", "{'a': 1}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/Símbolo inesperado|Se esperaba/);
  });
});
