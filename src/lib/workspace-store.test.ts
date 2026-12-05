// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const load = async () => {
  vi.resetModules();
  return import("./workspace-store");
};

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "dark";
});

describe("workspace store", () => {
  it("starts with the defaults when nothing is stored or the data is broken", async () => {
    const { workspaceStore, defaultWorkspace } = await load();
    expect(workspaceStore.getSnapshot()).toEqual(defaultWorkspace);
    expect(workspaceStore.getServerSnapshot()).toEqual(defaultWorkspace);
    localStorage.setItem("kfw:workspace", "{oops");
    expect((await load()).workspaceStore.getSnapshot()).toEqual(defaultWorkspace);
  });

  it("loads stored state, dropping unknown tools and extra tabs", async () => {
    localStorage.setItem(
      "kfw:workspace",
      JSON.stringify({
        favorites: ["base64", "nope", 3],
        tabs: ["base64", "hash", "uuid", "bcrypt", "qr", "webp", "favicon", "markdown", "mermaid"],
        theme: "light",
        persistInputs: false,
      }),
    );
    const s = (await load()).workspaceStore.getSnapshot();
    expect(s.favorites).toEqual(["base64"]);
    expect(s.tabs).toHaveLength(8);
    expect(s.theme).toBe("light");
    expect(s.persistInputs).toBe(false);
    localStorage.setItem("kfw:workspace", JSON.stringify({ favorites: "x" }));
    expect((await load()).workspaceStore.getSnapshot()).toMatchObject({
      favorites: [],
      theme: "dark",
      persistInputs: true,
    });
  });

  it("updates, persists and notifies through the actions", async () => {
    const { workspaceStore, workspaceActions } = await load();
    const listener = vi.fn();
    const unsubscribe = workspaceStore.subscribe(listener);

    workspaceActions.toggleFavorite("base64");
    workspaceActions.toggleFavorite("hash");
    workspaceActions.toggleFavorite("base64");
    expect(workspaceStore.getSnapshot().favorites).toEqual(["hash"]);

    for (const id of ["base64", "hash", "uuid", "bcrypt", "qr", "webp", "favicon", "markdown", "mermaid"] as const)
      workspaceActions.visit(id);
    workspaceActions.visit("mermaid");
    expect(workspaceStore.getSnapshot().tabs).toEqual([
      "hash",
      "uuid",
      "bcrypt",
      "qr",
      "webp",
      "favicon",
      "markdown",
      "mermaid",
    ]);
    workspaceActions.closeTab("hash");
    expect(workspaceStore.getSnapshot().tabs[0]).toBe("uuid");
    workspaceActions.closeOtherTabs("qr");
    expect(workspaceStore.getSnapshot().tabs).toEqual(["qr"]);

    workspaceActions.setTheme("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    workspaceActions.setPersistInputs(false);
    expect(JSON.parse(localStorage.getItem("kfw:workspace")!)).toMatchObject({ theme: "light", persistInputs: false });

    workspaceActions.reset();
    expect(workspaceStore.getSnapshot().theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(listener).toHaveBeenCalledTimes(18);
    unsubscribe();
    workspaceActions.setTheme("dark");
    expect(listener).toHaveBeenCalledTimes(18);
  });

  it("boots the stored theme before paint", async () => {
    const { themeBootScript } = await load();
    localStorage.setItem("kfw:workspace", JSON.stringify({ theme: "light" }));
    new Function(themeBootScript)();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
