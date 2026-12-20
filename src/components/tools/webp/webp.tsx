"use client";

import { useEffect, useState } from "react";
import { CircleAlert, Download, ExternalLink, LoaderCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ImageDrop } from "@/components/shared/image-drop";
import { NumberField } from "@/components/shared/number-field";
import { ToolShell } from "@/components/shared/tool-shell";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useToolOption } from "@/hooks/use-tool-option";
import { downloadBlob } from "@/lib/download";
import { brandExamples, exampleFile } from "@/lib/examples";
import { fileHandoff } from "@/lib/handoff";
import { canvasToBlob, createCanvas, loadImage } from "@/lib/image-canvas";
import { openImageInTab } from "@/lib/preview-tab";
import { formatBytes } from "@/lib/utils/format/bytes";
import { outputName, savings, scaledSize } from "@/lib/utils/image/convert";

const QUALITIES = Array.from({ length: 100 }, (_, i) => i + 1);

interface Output {
  key: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

export default function WebpConverter() {
  const t = useTranslations("tools.webp");
  const locale = useLocale();
  // An image dropped on the home page detector arrives through the hand-off.
  const [source, setSource] = useState<{ file: File; url: string } | null>(() => {
    const handed = fileHandoff.peek("webp");
    return handed ? { file: handed, url: URL.createObjectURL(handed) } : null;
  });
  useEffect(() => fileHandoff.clear("webp"), []);
  const file = source?.file ?? null;
  const sourceUrl = source?.url ?? null;
  const setFile = (f: File | null) =>
    setSource((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return f ? { file: f, url: URL.createObjectURL(f) } : null;
    });
  const [quality, setQuality] = useToolOption("webp", "quality", 80, QUALITIES);
  const [maxWidth, setMaxWidth] = useToolOption("webp", "maxWidth", 0);
  const [out, setOut] = useState<Output | { key: string; error: true } | null>(null);
  const key = file ? `${file.name}:${file.size}:${quality}:${maxWidth}` : "";

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let made: string | null = null;
    // Small debounce so dragging the quality slider does not encode on every step.
    const id = window.setTimeout(async () => {
      try {
        const img = await loadImage(file);
        const size = scaledSize(img.width, img.height, maxWidth > 0 ? maxWidth : 0);
        const [canvas, ctx] = createCanvas(size.width, size.height);
        ctx.drawImage(img.source, 0, 0, size.width, size.height);
        img.dispose();
        const blob = await canvasToBlob(canvas, "image/webp", quality / 100);
        made = URL.createObjectURL(blob);
        if (!cancelled) setOut({ key, blob, url: made, ...size });
      } catch {
        if (!cancelled) setOut({ key, error: true });
      }
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
      if (made) URL.revokeObjectURL(made);
    };
  }, [file, quality, maxWidth, key]);

  const current = out && out.key === key ? out : null;
  const openButton = (image: Blob, label: string) => (
    <Button
      variant="ghost"
      size="icon-xs"
      className="touch-target"
      onClick={() => void openImageInTab(image, `${label} · ${t("name")}`)}
      aria-label={t("openInTab", { label })}
      title={t("openInTab", { label })}
    >
      <ExternalLink />
    </Button>
  );

  return (
    <ToolShell
      toolId="webp"
      inputLabel={t("original")}
      outputLabel={t("converted")}
      onExample={async () => setFile(await exampleFile(brandExamples.banner))}
      onClear={() => setFile(null)}
      outputActions={
        current &&
        "blob" in current && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => downloadBlob(current.blob, outputName(file!.name))}
          >
            <Download />
            WEBP
          </Button>
        )
      }
      input={
        <div className="space-y-4 p-4">
          <ImageDrop onFile={([f]) => setFile(f)} label={t("choose")} hint={t("chooseHint")} />
          {file && sourceUrl && (
            <figure className="space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sourceUrl} alt={file.name} className="max-h-64 w-full rounded-md border object-contain" />
              <figcaption className="flex items-center justify-between gap-2 font-mono text-xs text-muted-foreground">
                <span data-testid="webp-original">
                  {file.name} · {formatBytes(file.size, locale)}
                </span>
                {openButton(file, t("original"))}
              </figcaption>
            </figure>
          )}
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{t("quality")}</span>
              <span className="font-mono">{quality}</span>
            </div>
            <Slider
              min={1}
              max={100}
              step={1}
              value={[quality]}
              onValueChange={([v]) => setQuality(v)}
              aria-label={t("quality")}
            />
          </div>
          <NumberField
            label={t("maxWidth")}
            suffix="px"
            min={0}
            value={maxWidth}
            onChange={setMaxWidth}
            className="w-40"
          />
        </div>
      }
      output={
        !file ? (
          <p className="p-4 text-sm text-muted-foreground">{t("hint")}</p>
        ) : !current ? (
          <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {t("encoding")}
          </p>
        ) : "error" in current ? (
          <p role="alert" className="flex items-center gap-2 p-4 text-sm text-destructive">
            <CircleAlert className="size-4" aria-hidden />
            {t("unreadable")}
          </p>
        ) : (
          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <p role="status" className="font-mono text-sm" data-testid="webp-result">
                WEBP · {current.width}×{current.height} · {formatBytes(current.blob.size, locale)}{" "}
                <span className={savings(file.size, current.blob.size) > 0 ? "text-success" : "text-destructive"}>
                  {t("saved", { percent: savings(file.size, current.blob.size) })}
                </span>
              </p>
              {openButton(current.blob, t("converted"))}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={t("converted")}
              className="max-h-[60vh] w-full rounded-md border object-contain"
            />
          </div>
        )
      }
    />
  );
}
