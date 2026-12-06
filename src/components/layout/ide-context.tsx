"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { workspaceActions } from "@/lib/workspace-store";

export type ExplorerView = "tools" | "favorites";

interface IdeContextValue {
  /** Desktop: the explorer is expanded (false = collapsed to a narrow rail). */
  explorerOpen: boolean;
  setExplorerOpen: (open: boolean) => void;
  /** On small screens the explorer is an overlay, closed by default. */
  mobileExplorerOpen: boolean;
  explorerView: ExplorerView;
  /** Shows a view; selecting the visible view again collapses the explorer (like VS Code). */
  showView: (view: ExplorerView, opts?: { toggle?: boolean; focusSearch?: boolean }) => void;
  /** Changes the view without opening the explorer (the collapsed rail filters its own icons). */
  setExplorerView: (view: ExplorerView) => void;
  closeMobileExplorer: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
  paletteOpen: boolean;
  paletteQuery: string;
  openPalette: (query?: string) => void;
  setPaletteOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
}

const IdeContext = createContext<IdeContextValue | null>(null);

export function IdeProvider({ children }: { children: ReactNode }) {
  // Collapsed explorer and favorites filter are remembered in this browser (workspace store).
  const { explorerOpen, favoritesOnly } = useWorkspace();
  const explorerView: ExplorerView = favoritesOnly ? "favorites" : "tools";
  const setExplorerOpen = workspaceActions.setExplorerOpen;
  const setExplorerView = useCallback(
    (view: ExplorerView) => workspaceActions.setFavoritesOnly(view === "favorites"),
    [],
  );
  const [mobileExplorerOpen, setMobileExplorerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const showView = useCallback<IdeContextValue["showView"]>(
    (view, { toggle = false, focusSearch = false } = {}) => {
      if (toggle && explorerOpen && explorerView === view && !focusSearch) {
        setExplorerOpen(false);
        setMobileExplorerOpen(false);
        return;
      }
      setExplorerView(view);
      setExplorerOpen(true);
      setMobileExplorerOpen(true);
      if (focusSearch) requestAnimationFrame(() => searchRef.current?.focus());
    },
    [explorerOpen, explorerView, setExplorerOpen, setExplorerView],
  );

  const openPalette = useCallback((query = "") => {
    setPaletteQuery(query);
    setPaletteOpen(true);
  }, []);

  const value = useMemo<IdeContextValue>(
    () => ({
      explorerOpen,
      setExplorerOpen,
      explorerView,
      showView,
      setExplorerView,
      mobileExplorerOpen,
      closeMobileExplorer: () => setMobileExplorerOpen(false),
      searchRef,
      paletteOpen,
      paletteQuery,
      openPalette,
      setPaletteOpen,
      settingsOpen,
      setSettingsOpen,
    }),
    [
      explorerOpen,
      setExplorerOpen,
      mobileExplorerOpen,
      explorerView,
      showView,
      setExplorerView,
      paletteOpen,
      paletteQuery,
      openPalette,
      settingsOpen,
    ],
  );

  return <IdeContext.Provider value={value}>{children}</IdeContext.Provider>;
}

export function useIde(): IdeContextValue {
  const ctx = useContext(IdeContext);
  if (!ctx) throw new Error("useIde must be used inside <IdeProvider>");
  return ctx;
}
