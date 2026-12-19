import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editorValue, renderWithIntl, setEditor } from "@/tests/render";
import DockerCompose from "./docker-compose";

describe("docker run ↔ Compose", () => {
  it("turns the example commands into a compose file", async () => {
    const { user } = renderWithIntl(<DockerCompose />);
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("docker-compose.yml")).toContain("postgres:"));
  });

  it("warns about flags without an equivalent and reports errors", async () => {
    renderWithIntl(<DockerCompose />);
    setEditor("docker run", "docker run --rm -P --ip 10.0.0.2 nginx");
    expect(await screen.findByTestId("converter-warnings")).toHaveTextContent("--ip");
    setEditor("docker run", "ls -la");
    expect(await screen.findByRole("alert")).toHaveTextContent("No es un comando docker run.");
  });

  it("remembers the direction with the content", async () => {
    const { user, unmount } = renderWithIntl(<DockerCompose />);
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    setEditor("docker-compose.yml", "services:\n  a:\n    image: a\n");
    await waitFor(() => expect(localStorage.getItem("kfw:input:docker-compose:direction")).toContain("1"));
    await waitFor(() => expect(editorValue("docker run")).toContain("--name a"));
    unmount();
    renderWithIntl(<DockerCompose />);
    await waitFor(() => expect(editorValue("docker run")).toContain("--name a"));
  });

  it("turns a compose file back into commands", async () => {
    const { user } = renderWithIntl(<DockerCompose />);
    await user.click(screen.getByRole("button", { name: "Intercambiar" }));
    await user.click(screen.getByRole("button", { name: "Ejemplo" }));
    await waitFor(() => expect(editorValue("docker run")).toContain("docker run -d"));
    setEditor("docker-compose.yml", "services:\n  a:\n    image: a\n    secrets: [x]\n");
    expect(await screen.findByTestId("converter-warnings")).toHaveTextContent("secrets");
    setEditor("docker-compose.yml", "version: '3'");
    expect(await screen.findByRole("alert")).toHaveTextContent("Falta la sección services");
  });
});
