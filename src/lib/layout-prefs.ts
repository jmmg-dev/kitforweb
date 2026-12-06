/**
 * Explorer layout preferences (collapsed explorer, favorites filter), kept in cookies so an
 * inline script can apply them before the first paint: the pages are static, so the server
 * never reads them and they never make a page dynamic.
 *
 * The state is mirrored on <html> as `data-explorer` and `data-favorites`; CSS uses those to
 * show the right explorer before React hydrates, with no flash.
 */
export interface LayoutPrefs {
  /** Desktop explorer expanded (false = collapsed to the rail). */
  explorerOpen: boolean;
  /** The explorer and the rail list only the favorite tools. */
  favoritesOnly: boolean;
}

export const EXPLORER_COOKIE = "kfw-explorer";
export const FAVORITES_COOKIE = "kfw-favorites";
/** Style the boot script adds to hide non-favorite tools until React renders the favorites view. */
export const FAVORITES_BOOT_STYLE_ID = "kfw-favorites-boot";

const ONE_YEAR = 60 * 60 * 24 * 365;

export const defaultLayoutPrefs: LayoutPrefs = { explorerOpen: true, favoritesOnly: false };

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** Writes a cookie, or deletes it with `null` (defaults are simply no cookie). */
function writeCookie(name: string, value: string | null): void {
  document.cookie =
    value === null
      ? `${name}=; Path=/; Max-Age=0; SameSite=Lax`
      : `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`;
}

function load(): LayoutPrefs {
  return {
    explorerOpen: readCookie(EXPLORER_COOKIE) !== "collapsed",
    favoritesOnly: readCookie(FAVORITES_COOKIE) === "on",
  };
}

/** Mirrors the state on <html>, where the CSS that hides one explorer or the other reads it. */
function apply(prefs: LayoutPrefs): void {
  const html = document.documentElement;
  html.dataset.explorer = prefs.explorerOpen ? "open" : "collapsed";
  html.dataset.favorites = prefs.favoritesOnly ? "on" : "off";
}

let state: LayoutPrefs | null = null;
const listeners = new Set<() => void>();

function set(next: LayoutPrefs): void {
  state = next;
  writeCookie(EXPLORER_COOKIE, next.explorerOpen ? null : "collapsed");
  writeCookie(FAVORITES_COOKIE, next.favoritesOnly ? "on" : null);
  apply(next);
  listeners.forEach((l) => l());
}

export const layoutStore = {
  getSnapshot(): LayoutPrefs {
    if (state === null) state = typeof document === "undefined" ? defaultLayoutPrefs : load();
    return state;
  },
  getServerSnapshot(): LayoutPrefs {
    return defaultLayoutPrefs;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const layoutActions = {
  setExplorerOpen(explorerOpen: boolean) {
    set({ ...layoutStore.getSnapshot(), explorerOpen });
  },
  setFavoritesOnly(favoritesOnly: boolean) {
    set({ ...layoutStore.getSnapshot(), favoritesOnly });
  },
  /** Back to the defaults ("Clear all local data" in Settings): deletes the cookies. */
  reset() {
    set(defaultLayoutPrefs);
  },
};

/**
 * Inline script for <head>: marks <html> from the cookies before the first paint and, with the
 * favorites filter on, hides every tool that is not a favorite (favorites live in localStorage)
 * until React renders the favorites view and removes that style.
 */
export const layoutBootScript = `try{var c=document.cookie,h=document.documentElement;h.dataset.explorer=/(?:^|; )${EXPLORER_COOKIE}=collapsed/.test(c)?"collapsed":"open";if(/(?:^|; )${FAVORITES_COOKIE}=on/.test(c)){h.dataset.favorites="on";var f=(JSON.parse(localStorage.getItem("kfw:workspace")||"{}").favorites||[]).map(function(i){return'[data-tool="'+String(i).replace(/[^a-z0-9-]/g,"")+'"]'}).join(","),s=document.createElement("style");s.id="${FAVORITES_BOOT_STYLE_ID}";s.textContent=f?"[data-tool]:not("+f+"),[data-tool-group]:not(:has("+f+")){display:none}":"[data-tool],[data-tool-group]{display:none}";document.head.appendChild(s)}else h.dataset.favorites="off"}catch(e){}`;
