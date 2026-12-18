"use client";

import { useEffect, useState } from "react";
import { Maximize, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const clamp = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** Zoom level of a diagram preview; Ctrl/Cmd + wheel over `ref` zooms too. */
export function useDiagramZoom<T extends HTMLElement = HTMLDivElement>() {
  const [zoom, setZoom] = useState(1);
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
  return { zoom, setZoom, ref };
}

/** Zoom out / percentage (resets) / zoom in / reset view buttons for a diagram preview. */
export function ZoomControls({
  zoom,
  setZoom,
  labels,
}: {
  zoom: number;
  setZoom: (update: (z: number) => number) => void;
  labels: { zoomOut: string; zoomReset: string; zoomIn: string; fit: string };
}) {
  return (
    <>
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
