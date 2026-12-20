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
 * Zooms the diagram inside `el` by pinching it with two fingers: the point between them stays under
 * them, so moving both also moves the diagram. Returns the function that turns it off.
 */
function pinchToZoom(el: HTMLElement, onZoom: (zoom: number) => void): () => void {
  let pinch: { diagram: HTMLElement; zoom: number; distance: number; x: number; y: number } | null = null;
  const read = ([a, b]: TouchList) => ({
    distance: Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY),
    x: (a!.clientX + b!.clientX) / 2,
    y: (a!.clientY + b!.clientY) / 2,
  });
  const onStart = (e: TouchEvent) => {
    const diagram = el.firstElementChild;
    if (e.touches.length !== 2 || !(diagram instanceof HTMLElement) || !diagram.offsetWidth) return;
    e.preventDefault();
    const { distance, x, y } = read(e.touches);
    const box = diagram.getBoundingClientRect();
    const zoom = box.width / diagram.offsetWidth;
    // The point of the diagram between the fingers, at 100 %
    pinch = { diagram, zoom, distance: Math.max(distance, 1), x: (x - box.left) / zoom, y: (y - box.top) / zoom };
    diagram.style.transition = "none";
  };
  const onMove = (e: TouchEvent) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const { distance, x, y } = read(e.touches);
    const zoom = clamp((pinch.zoom * distance) / pinch.distance);
    // Applied here too, before React does: the scroll needs the new size
    pinch.diagram.style.transform = `scale(${zoom})`;
    const box = pinch.diagram.getBoundingClientRect();
    el.scrollLeft += box.left + pinch.x * zoom - x;
    el.scrollTop += box.top + pinch.y * zoom - y;
    onZoom(zoom);
  };
  const onEnd = () => {
    if (pinch) pinch.diagram.style.transition = "";
    pinch = null;
  };
  // One finger scrolls as usual; two are ours, not the zoom of the page
  el.style.touchAction = "pan-x pan-y";
  // Native listeners: React's touch handlers are passive
  el.addEventListener("touchstart", onStart, { passive: false });
  el.addEventListener("touchmove", onMove, { passive: false });
  el.addEventListener("touchend", onEnd);
  el.addEventListener("touchcancel", onEnd);
  return () => {
    onEnd();
    el.style.touchAction = "";
    el.removeEventListener("touchstart", onStart);
    el.removeEventListener("touchmove", onMove);
    el.removeEventListener("touchend", onEnd);
    el.removeEventListener("touchcancel", onEnd);
  };
}

/**
 * Zoom level and pointer mode of a diagram preview. `ref` goes on its scroll container:
 * Ctrl/Cmd + wheel over it or pinching it with two fingers zooms, and in "pan" mode dragging with the mouse scrolls it.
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
    if (el) return pinchToZoom(el, setZoom);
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
