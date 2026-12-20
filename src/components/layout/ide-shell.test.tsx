import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { handoff } from "@/lib/handoff";
import { layoutStore } from "@/lib/layout-prefs";
import { aboutPath, homePath, supportPath, toolPath } from "@/lib/routes";
import { statusStore } from "@/lib/status-store";
import { workspaceActions, workspaceStore } from "@/lib/workspace-store";
import { navigation } from "@/tests/next-mocks";
import { renderWithIntl } from "@/tests/render";
import { IdeShell } from "./ide-shell";
import { useIde } from "./ide-context";

const at = (path: string) => (navigation.pathname = path);
const renderShell = () => renderWithIntl(<IdeShell>page</IdeShell>);
const explorer = () => screen.getByRole("complementary", { name: "Explorador" });
const tabs = () => screen.getByRole("navigation", { name: "Herramientas abiertas" });

describe("IDE shell", () => {
  it("lists every tool by group, searches and keeps favorites", async () => {
    const { user } = renderShell();
    expect(screen.getByRole("main")).toHaveTextContent("page");
    expect(within(explorer()).getByRole("link", { name: "Formatear JSON" })).toBeInTheDocument();
    expect(within(explorer()).getByRole("button", { name: "Ajustes" })).toBeInTheDocument();

    const search = screen.getByRole("searchbox", { name: "Buscar herramienta…" });
    fireEvent.change(search, { target: { value: "jwt" } });
    expect(within(explorer()).queryByRole("link", { name: "Formatear JSON" })).not.toBeInTheDocument();
    expect(within(explorer()).queryByRole("button", { name: "Ajustes" })).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: "zzzz" } });
    expect(screen.getByText("Ninguna herramienta coincide con tu búsqueda.")).toBeInTheDocument();
    fireEvent.keyDown(search, { key: "Escape" });
    expect(search).toHaveValue("");
    fireEvent.keyDown(search, { key: "a" });

    await user.click(screen.getByRole("button", { name: "Añadir Formatear JSON a favoritos" }));
    expect(workspaceStore.getSnapshot().favorites).toEqual(["json-format"]);
    await user.click(screen.getByRole("button", { name: "Mostrar solo favoritos" }));
    expect(screen.getByRole("complementary", { name: "Favoritos" })).toBeInTheDocument();
    expect(layoutStore.getSnapshot().favoritesOnly).toBe(true);
    await user.click(screen.getByRole("button", { name: "Quitar Formatear JSON de favoritos" }));
    expect(screen.getByText(/Aún no hay favoritos/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mostrar solo favoritos" }));
    expect(explorer()).toBeInTheDocument();
  });

  // A long chain of clicks: under the full suite with coverage it can go past the 5 s default.
  it("collapses to a rail and expands again", { timeout: 15_000 }, async () => {
    at(homePath("es"));
    const { user } = renderShell();
    expect(within(explorer()).queryByRole("link", { name: "Sobre el proyecto" })).not.toBeInTheDocument();
    workspaceActions.toggleFavorite("uuid");
    await user.click(screen.getByRole("button", { name: "Contraer menú" }));
    expect(document.documentElement.dataset.explorer).toBe("collapsed");
    // Remembered in this browser.
    expect(layoutStore.getSnapshot().explorerOpen).toBe(false);
    const rail = screen.getByRole("navigation", { name: "Explorador" });
    expect(within(rail).queryByRole("link", { name: "Sobre el proyecto" })).not.toBeInTheDocument();

    // Every tool as an icon; the star narrows them to the favorites, like in the explorer.
    expect(within(rail).getByRole("link", { name: "Formatear JSON" })).toHaveAttribute(
      "href",
      toolPath("json-format", "es"),
    );
    await user.click(within(rail).getByRole("button", { name: "Mostrar solo favoritos" }));
    expect(layoutStore.getSnapshot().favoritesOnly).toBe(true);
    expect(within(rail).queryByRole("link", { name: "Formatear JSON" })).not.toBeInTheDocument();
    expect(within(rail).getByRole("link", { name: "UUID" })).toBeInTheDocument();
    await user.click(within(rail).getByRole("button", { name: "Mostrar solo favoritos" }));
    expect(within(rail).getByRole("link", { name: "Formatear JSON" })).toBeInTheDocument();

    // The magnifier opens the search palette.
    await user.click(within(rail).getByRole("button", { name: "Buscar" }));
    expect(await screen.findByRole("dialog", { name: "Paleta de comandos" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(within(rail).getByRole("link", { name: "Apoya mis proyectos" })).toHaveAttribute("href", supportPath("es"));
    expect(within(rail).getByRole("link", { name: "Inicio" })).toBeInTheDocument();
    await user.click(within(rail).getByRole("button", { name: "Ajustes" }));
    expect(await screen.findByRole("dialog", { name: "Ajustes" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(within(rail).getByRole("button", { name: "Expandir menú" }));
    expect(document.documentElement.dataset.explorer).toBe("open");
  });

  it("opens a tab for each visited tool and closes them", async () => {
    at(homePath("es"));
    const { user, rerender } = renderShell();
    expect(within(tabs()).getByRole("link", { name: "Inicio" })).toBeInTheDocument();
    at(toolPath("json-format", "es"));
    rerender(<IdeShell>page</IdeShell>);
    at(toolPath("uuid", "es"));
    rerender(<IdeShell>page</IdeShell>);
    at(toolPath("hash", "es"));
    rerender(<IdeShell>page</IdeShell>);
    expect(workspaceStore.getSnapshot().tabs).toEqual(["json-format", "uuid", "hash"]);
    at(toolPath("uuid", "es"));
    rerender(<IdeShell>page</IdeShell>);

    await user.click(screen.getByRole("button", { name: /^Cerrar .*UUID/ }));
    expect(navigation.router.push).toHaveBeenCalledWith(toolPath("hash", "es"));
    const first = within(tabs()).getAllByRole("link")[0].parentElement!;
    fireEvent(first, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    fireEvent(first, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
    expect(workspaceStore.getSnapshot().tabs).toEqual(["hash"]);

    at(toolPath("hash", "es"));
    rerender(<IdeShell>page</IdeShell>);
    await user.click(screen.getByRole("button", { name: /^Cerrar / }));
    expect(navigation.router.push).toHaveBeenLastCalledWith(homePath("es"));
  });

  it("scrolls the tabs until the current one is whole in view", () => {
    at(toolPath("json-format", "es"));
    let tab = { left: 250, right: 350 };
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      return (this.tagName === "NAV" ? { left: 0, right: 300 } : tab) as DOMRect;
    });
    const { rerender } = renderShell();
    expect(tabs().scrollLeft).toBe(50);
    tab = { left: -20, right: 80 };
    at(toolPath("uuid", "es"));
    rerender(<IdeShell>page</IdeShell>);
    expect(tabs().scrollLeft).toBe(30);
    rect.mockRestore();
  });

  it("shows the editor status, switches theme and language from the status bar", async () => {
    const { user } = renderShell();
    expect(screen.getByText("100% local")).toBeInTheDocument();
    // Short label for phones, swapped by CSS.
    expect(screen.getByText("100%")).toBeInTheDocument();
    // The link to the source code closes the bar.
    expect(within(screen.getByRole("contentinfo")).getAllByRole("link").at(-1)).toHaveAccessibleName("GitHub");
    const signature = screen.getByRole("link", { name: "JMMG.dev" });
    expect(signature).toHaveAttribute("href", "https://jmmg.dev");
    expect(signature).toHaveAttribute("target", "_blank");
    expect(signature.parentElement).toHaveTextContent("Powered by JMMG.dev · © 2026");
    act(() => statusStore.set({ line: 2, column: 5, chars: 1234, bytes: 1300, kind: "json" }));
    expect(screen.getByTestId("status-kind")).toHaveTextContent("Detectado: JSON");
    expect(screen.getByText("Lín 2, Col 5")).toBeInTheDocument();
    expect(screen.getByText("1234 caracteres")).toBeInTheDocument();
    act(() => statusStore.set({ line: 1, column: 1, chars: 0, bytes: 0, kind: null }));
    expect(screen.queryByTestId("status-kind")).not.toBeInTheDocument();

    const theme = workspaceStore.getSnapshot().theme;
    await user.click(screen.getByRole("button", { name: theme === "dark" ? "Claro" : "Oscuro" }));
    expect(workspaceStore.getSnapshot().theme).not.toBe(theme);
    await user.click(screen.getByRole("button", { name: theme === "dark" ? "Oscuro" : "Claro" }));

    await user.click(screen.getByRole("button", { name: "Idioma: ES" }));
    const english = await screen.findByRole("link", { name: /English/ });
    expect(screen.getByRole("link", { name: /Español/ })).toHaveAttribute("aria-current", "true");
    await user.click(english);
    expect(document.cookie).toContain("NEXT_LOCALE=en");
    act(() => statusStore.set(null));
  });

  it("changes the settings and clears local data", async () => {
    const { user } = renderShell();
    workspaceActions.toggleFavorite("uuid");
    await user.click(within(explorer()).getByRole("button", { name: "Contraer menú" }));
    await user.click(
      within(screen.getByRole("navigation", { name: "Explorador" })).getByRole("button", { name: "Ajustes" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Ajustes" });
    await user.click(within(dialog).getByRole("radio", { name: "Claro" }));
    expect(workspaceStore.getSnapshot().theme).toBe("light");
    await user.click(within(dialog).getByRole("radio", { name: "Oscuro" }));
    await user.click(within(dialog).getByRole("switch", { name: "Recordar mi último contenido" }));
    expect(workspaceStore.getSnapshot().persistInputs).toBe(false);
    await user.click(within(dialog).getByRole("button", { name: "Borrar todos los datos locales" }));
    expect(within(dialog).getByRole("button", { name: "Datos locales borrados" })).toBeInTheDocument();
    expect(workspaceStore.getSnapshot().favorites).toEqual([]);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Clearing local data also restores the expanded explorer, which has its own Settings entry.
    expect(layoutStore.getSnapshot().explorerOpen).toBe(true);
    await user.click(within(explorer()).getByRole("button", { name: "Ajustes" }));
    const reopened = await screen.findByRole("dialog", { name: "Ajustes" });
    expect(within(reopened).getByRole("button", { name: "Borrar todos los datos locales" })).toBeInTheDocument();
    await user.click(within(reopened).getByRole("link", { name: /Français/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("drives the explorer from the mobile navigation", async () => {
    at(homePath("es"));
    const { user } = renderShell();
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    expect(within(nav).getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
    await user.click(within(nav).getByRole("button", { name: "Favoritos" }));
    expect(within(nav).getByRole("button", { name: "Favoritos" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(nav).getByRole("button", { name: "Favoritos" }));
    expect(within(nav).getByRole("button", { name: "Favoritos" })).toHaveAttribute("aria-pressed", "false");
    await user.click(within(nav).getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(screen.getByRole("searchbox", { name: "Buscar herramienta…" })).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(within(nav).getByRole("button", { name: "Buscar" })).toHaveAttribute("aria-pressed", "false");
    await user.click(within(nav).getByRole("button", { name: "Buscar" }));
    await user.click(within(explorer()).getByRole("link", { name: "Formatear JSON" }));
    expect(within(nav).getByRole("button", { name: "Buscar" })).toHaveAttribute("aria-pressed", "false");
    await user.click(within(nav).getByRole("button", { name: "Ajustes" }));
    expect(await screen.findByRole("dialog", { name: "Ajustes" })).toBeInTheDocument();
  });

  it("opens the command palette to jump to tools, pages and settings", async () => {
    const { user } = renderShell();
    await user.click(screen.getByRole("button", { name: /Comandos/ }));
    const dialog = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    const input = within(dialog).getByPlaceholderText("Busca una herramienta o pega contenido…");
    await user.type(input, "uuid");
    await user.click(within(dialog).getByRole("option", { name: /Generador de UUID|UUID/ }));
    expect(navigation.router.push).toHaveBeenCalledWith(toolPath("uuid", "es"));

    await user.keyboard("{Control>}k{/Control}");
    let palette = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    await user.click(within(palette).getByRole("option", { name: "Inicio" }));
    expect(navigation.router.push).toHaveBeenLastCalledWith(homePath("es"));
    await user.keyboard("{Control>}k{/Control}");
    palette = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    await user.click(within(palette).getByRole("option", { name: "Sobre el proyecto" }));
    expect(navigation.router.push).toHaveBeenLastCalledWith(aboutPath("es"));
    await user.keyboard("{Meta>}k{/Meta}");
    palette = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    const theme = workspaceStore.getSnapshot().theme;
    await user.click(within(palette).getByRole("option", { name: theme === "dark" ? "Claro" : "Oscuro" }));
    expect(workspaceStore.getSnapshot().theme).not.toBe(theme);
    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Paleta de comandos" })).not.toBeInTheDocument());
    await user.keyboard("{Control>}k{/Control}");
    palette = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    await user.click(within(palette).getByRole("option", { name: "Ajustes" }));
    expect(await screen.findByRole("dialog", { name: "Ajustes" })).toBeInTheDocument();
  });

  it("detects pasted content in the palette and opens it in the right tool", async () => {
    const { user } = renderShell();
    await user.keyboard("{Control>}k{/Control}");
    const palette = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    const input = within(palette).getByRole("combobox");
    fireEvent.paste(input, { clipboardData: { getData: () => "a,b\n1,2" } });
    expect(input).toHaveValue("a,b …");
    expect(within(palette).queryByText("Herramientas")).not.toBeInTheDocument();
    await user.click(within(palette).getByRole("option", { name: /→ abrir en/ }));
    expect(handoff.peek("json-csv")).toBe("a,b\n1,2");
    handoff.clear("json-csv");

    await user.keyboard("{Control>}k{/Control}");
    const again = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    const box = within(again).getByRole("combobox");
    fireEvent.paste(box, { clipboardData: { getData: () => "one line" } });
    await user.type(box, "zzzzzz");
    expect(within(again).getByText("Sin resultados.")).toBeInTheDocument();
  });

  it("opens the palette with the query of a search link", async () => {
    at(homePath("es"));
    window.history.replaceState(null, "", "/es?q=json");
    renderShell();
    const palette = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    expect(within(palette).getByRole("combobox")).toHaveValue("json");
    window.history.replaceState(null, "", "/");
  });

  it("requires the provider", () => {
    const Orphan = () => {
      useIde();
      return null;
    };
    expect(() => renderWithIntl(<Orphan />)).toThrow("useIde must be used inside <IdeProvider>");
  });
});
