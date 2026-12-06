import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { layoutActions } from "@/lib/layout-prefs";
import { workspaceActions } from "@/lib/workspace-store";
import { navigation } from "@/tests/next-mocks";

// Next.js router, links and lazy loading, and the CodeMirror editor (see src/tests/next-mocks.tsx).
vi.mock("next/navigation", async () => (await import("@/tests/next-mocks")).nextNavigation);
vi.mock("next/link", async () => ({ default: (await import("@/tests/next-mocks")).Link }));
vi.mock("next/dynamic", async () => ({ default: (await import("@/tests/next-mocks")).dynamic }));
vi.mock("@/components/shared/code-editor", async () => ({
  CodeEditor: (await import("@/tests/next-mocks")).CodeEditor,
}));

// Debounced inputs and async work (workers, crypto) can take over a second when the whole suite runs in parallel.
configure({ asyncUtilTimeout: 4000 });

// jsdom lacks the browser APIs below; components only need them to exist.
// Desktop layout by default: every media query matches unless a test says otherwise.
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: !/max-width|prefers-reduced-motion/.test(query),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

class IntersectionObserverStub {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
globalThis.IntersectionObserver ??= IntersectionObserverStub as unknown as typeof IntersectionObserver;

// Node's TextEncoder returns Node's Uint8Array, which fails `instanceof Uint8Array` against jsdom's
// globals (jose rejects HMAC secrets because of it); return the page's own Uint8Array instead.
if (!(new TextEncoder().encode("") instanceof Uint8Array)) {
  const NativeTextEncoder = TextEncoder;
  globalThis.TextEncoder = class extends NativeTextEncoder {
    encode(input?: string) {
      return new Uint8Array(super.encode(input));
    }
  } as typeof TextEncoder;
}

Element.prototype.scrollIntoView ??= function () {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= function () {};
Element.prototype.setPointerCapture ??= function () {};

// CodeMirror measures text through ranges.
document.createRange = () => {
  const range = new Range();
  range.getBoundingClientRect = () => new DOMRect();
  range.getClientRects = () =>
    ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  return range;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  navigation.pathname = "/es";
  localStorage.clear();
  window.location.hash = "";
  workspaceActions.reset();
  layoutActions.reset();
});
