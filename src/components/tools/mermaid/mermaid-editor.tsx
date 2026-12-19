"use client";

import { CircleAlert, Download, ImageDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { CodeEditor } from "@/components/shared/code-editor";
import { useDiagramZoom, ZoomControls } from "@/components/shared/diagram-zoom";
import { FileOpenButton } from "@/components/shared/file-drop";
import { ToolShell } from "@/components/shared/tool-shell";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebounced } from "@/hooks/use-debounced";
import { useShareHash } from "@/hooks/use-share-hash";
import { useToolInput } from "@/hooks/use-tool-input";
import { useMermaid } from "@/hooks/use-mermaid";
import { downloadBlob } from "@/lib/download";
import { embedFont, svgToPng } from "@/lib/svg-export";
import { mermaidTemplates, templateOf, type MermaidTemplate } from "./templates";

const isShared = (v: unknown): v is { code: string } =>
  typeof v === "object" && v !== null && typeof (v as { code?: unknown }).code === "string";

export default function MermaidEditor() {
  const t = useTranslations("tools.mermaid");
  const tc = useTranslations("common");
  const share = useShareHash("mermaid", isShared);
  const [code, setCode] = useToolInput("mermaid", mermaidTemplates.flowchart, {
    initial: () => share.readInitial()?.code ?? null,
  });
  // The last type of diagram in the editor: "Example" loads that one, also after clearing it
  const current = templateOf(code);
  const [example, setExample] = useState<MermaidTemplate>(current ?? "flowchart");
  if (current && current !== example) setExample(current);
  const debounced = useDebounced(code, 300);
  const { svg, error } = useMermaid(debounced);
  const { zoom, setZoom, mode, setMode, ref: previewRef } = useDiagramZoom();

  return (
    <ToolShell
      toolId="mermaid"
      inputLabel="diagram.mmd"
      outputLabel={t("preview")}
      defaultInputSize={40}
      onExample={() => setCode(mermaidTemplates[example])}
      onClear={() => setCode("")}
      inputCopy={code}
      inputActions={<FileOpenButton accept=".mmd,.mermaid,.txt,text/plain" onText={setCode} />}
      // The preview copies the rendered SVG; the code is copied from the editor.
      outputCopy={svg ?? ""}
      onShare={() => share.createLink({ code })}
      toolbar={
        <Select value={current ?? ""} onValueChange={(v) => setCode(mermaidTemplates[v as MermaidTemplate])}>
          <SelectTrigger size="sm" className="h-7 w-auto gap-1 text-xs" aria-label={t("templates")}>
            <SelectValue placeholder={t("templates")} />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(mermaidTemplates) as MermaidTemplate[]).map((k) => (
              <SelectItem key={k} value={k}>
                {t(`template.${k}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      outputActions={
        <>
          <ZoomControls
            zoom={zoom}
            setZoom={setZoom}
            mode={mode}
            setMode={setMode}
            labels={{
              pan: t("pan"),
              select: t("select"),
              zoomOut: t("zoomOut"),
              zoomReset: t("zoomReset"),
              zoomIn: t("zoomIn"),
              fit: t("fit"),
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={!svg}
            onClick={async () =>
              downloadBlob(new Blob([await embedFont(svg)], { type: "image/svg+xml" }), "diagram.svg")
            }
          >
            <Download />
            SVG
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={!svg}
            onClick={async () => downloadBlob(await svgToPng(await embedFont(svg)), "diagram.png")}
          >
            <ImageDown />
            PNG
          </Button>
        </>
      }
      input={<CodeEditor value={code} onChange={setCode} ariaLabel={t("code")} placeholder={t("placeholder")} />}
      output={
        <div className="relative flex h-full min-h-0 flex-col">
          {error && (
            <div
              role="alert"
              className="flex shrink-0 items-start gap-2 border-b bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <pre className="font-mono whitespace-pre-wrap">{error}</pre>
            </div>
          )}
          {!svg && !error ? (
            <p className="p-4 text-sm text-muted-foreground">{tc("emptyHint")}</p>
          ) : (
            <div ref={previewRef} className="min-h-0 flex-1 overflow-auto p-4" data-testid="mermaid-preview">
              <div
                className="origin-top-left transition-transform [&_svg]:h-auto [&_svg]:max-w-none"
                style={{ transform: `scale(${zoom})`, opacity: error ? 0.4 : 1 }}
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          )}
        </div>
      }
    />
  );
}
