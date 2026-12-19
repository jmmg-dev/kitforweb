"use client";

import { useEffect, useState } from "react";
import { Hand, Maximize, MousePointer2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const clamp = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** "pan" drags the diagram with a hand; "select" is the normal pointer, which selects its text. */
export type PointerMode = "pan" | "select";

/** Scrolls `el` by dragging it with the mouse. Returns the function that turns it off. */
function dragToScroll(el: HTMLElement): () => void {
  let drag: { x: number; y: number; left: number; top: number } | null = null;
  // The hand always shows, also when the whole diagram fits: it says which mode is on
  const setCursor = () => (el.style.cursor = drag ? "grabbing" : "grab");
  const onDown = (e: PointerEvent) => {
    // Touch already scrolls by itself
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const box = el.getBoundingClientRect();
    // On the scrollbars, let them work
    if (e.clientX - box.left >= el.clientWidth || e.clientY - box.top >= el.clientHeight) return;
    drag = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    // Keeps dragging when the pointer leaves the panel
    el.setPointerCapture(e.pointerId);
    setCursor();
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    el.scrollLeft = drag.left - (e.clientX - drag.x);
    el.scrollTop = drag.top - (e.clientY - drag.y);
  };
  const onEnd = () => {
    drag = null;
    setCursor();
  };
  setCursor();
  el.style.userSelect = "none";
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onEnd);
  el.addEventListener("pointercancel", onEnd);
  return () => {
    el.style.userSelect = "";
    el.style.cursor = "";
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onEnd);
    el.removeEventListener("pointercancel", onEnd);
  };
}

/**
 * Zoom level and pointer mode of a diagram preview. `ref` goes on its scroll container:
 * Ctrl/Cmd + wheel over it zooms, and in "pan" mode dragging with the mouse scrolls it.
 */
export function useDiagramZoom<T extends HTMLElement = HTMLDivElement>() {
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<PointerMode>("pan");
  // A callback ref, so the listener follows a preview that mounts later or is replaced.
  const [el, ref] = useState<T | null>(null);
  // Native listener: React's wheel handlers are passive and cannot stop the page zoom.
  useEffect(() => {
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom((z) => clamp(z * (e.deltaY < 0 ? 1.1 : 0.9)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [el]);
  useEffect(() => {
    if (el && mode === "pan") return dragToScroll(el);
  }, [el, mode]);
  return { zoom, setZoom, mode, setMode, ref };
}

/** Hand / pointer, then zoom out / percentage (resets) / zoom in / reset view buttons for a diagram preview. */
export function ZoomControls({
  zoom,
  setZoom,
  mode,
  setMode,
  labels,
}: {
  zoom: number;
  setZoom: (update: (z: number) => number) => void;
  mode: PointerMode;
  setMode: (mode: PointerMode) => void;
  labels: { pan: string; select: string; zoomOut: string; zoomReset: string; zoomIn: string; fit: string };
}) {
  return (
    <>
      <Button
        type="button"
        variant={mode === "pan" ? "secondary" : "ghost"}
        size="icon-xs"
        aria-label={labels.pan}
        title={labels.pan}
        aria-pressed={mode === "pan"}
        onClick={() => setMode("pan")}
      >
        <Hand />
      </Button>
      <Button
        type="button"
        variant={mode === "select" ? "secondary" : "ghost"}
        size="icon-xs"
        aria-label={labels.select}
        title={labels.select}
        aria-pressed={mode === "select"}
        onClick={() => setMode("select")}
      >
        <MousePointer2 />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={labels.zoomOut}
        onClick={() => setZoom((z) => clamp(z / 1.25))}
      >
        <ZoomOut />
      </Button>
      <button
        type="button"
        onClick={() => setZoom(() => 1)}
        className="w-12 text-center font-mono text-xs text-muted-foreground tabular-nums hover:text-foreground"
        aria-label={`${labels.zoomReset} ${Math.round(zoom * 100)}%`}
      >
        {Math.round(zoom * 100)}%
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={labels.zoomIn}
        onClick={() => setZoom((z) => clamp(z * 1.25))}
      >
        <ZoomIn />
      </Button>
      <Button type="button" variant="ghost" size="icon-xs" aria-label={labels.fit} onClick={() => setZoom(() => 1)}>
        <Maximize />
      </Button>
    </>
  );
}
