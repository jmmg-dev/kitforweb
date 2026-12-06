"use client";

import { useSyncExternalStore } from "react";
import { layoutStore, type LayoutPrefs } from "@/lib/layout-prefs";

/** Explorer layout preferences from the cookies (the defaults while hydrating). */
export function useLayoutPrefs(): LayoutPrefs {
  return useSyncExternalStore(layoutStore.subscribe, layoutStore.getSnapshot, layoutStore.getServerSnapshot);
}

const noop = () => () => {};

/** False while React hydrates the server HTML, true afterwards (and in client-only renders). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
