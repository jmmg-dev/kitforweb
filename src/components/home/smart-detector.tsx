"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ShieldCheck, Sparkles, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { CodeEditor, type EditorLanguage } from "@/components/shared/code-editor";
import { FileDrop, FileOpenButton } from "@/components/shared/file-drop";
import { Button } from "@/components/ui/button";
import { getTool, tools, type ToolId } from "@/config/tools";
import { useAppLocale } from "@/hooks/use-app-locale";
import { detectTools } from "@/lib/detect-tools";
import { fileHandoff, handoff } from "@/lib/handoff";
import { toolPath } from "@/lib/routes";
import { cn } from "cn";
import { detectKind, type DataKind } from "@/lib/utils/detect/detectors";

/** Time the user has to pick another tool (or stay) before the selected one opens. */
export const AUTO_OPEN_MS = 3000;

/** Highlighting for the kinds that have a CodeMirror language; the rest stays plain text. */
const LANGUAGES: Partial<Record<DataKind, EditorLanguage>> = {
  json: "json",
  xml: "xml",
  html: "html",
  sql: "sql",
  yaml: "yaml",
};

/** Tools that take an image file, best first; only the published ones are offered. */
const IMAGE_TOOLS: ToolId[] = ["favicon", "webp"];

/** Raster images go to the image tools as files. SVG is text, so it goes through detection. */
const isImage = (file: File) => file.type.startsWith("image/") && file.type !== "image/svg+xml";

/** A file read as text that is really binary (NUL bytes or many undecodable characters). */
const looksBinary = (text: string) => text.includes("\u0000") || (text.match(/\uFFFD/g)?.length ?? 0) > 8;

/** A file the detector cannot show as text: an image (with its preview URL) or other binary. */
type Upload = { file: File; url: string | null };

function isEditable(el: Element | null): boolean {
  if (!el) return false;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable;
}

/**
 * "Paste and go": recognises what was pasted, typed, dropped or opened and offers the right
 * tools. After AUTO_OPEN_MS without a choice it opens the selected one with the content
 * already loaded. Content travels through memory, never the URL.
 */
export function SmartDetector() {
  const t = useTranslations();
  const locale = useAppLocale();
  const router = useRouter();
  const [text, setText] = useState("");
  const [selected, setSelected] = useState(0);
  // The countdown stops when the user chooses to stay; editing the content starts it again.
  const [stayed, setStayed] = useState(false);
  // Bumped on every edit so the progress bar starts over.
  const [run, setRun] = useState(0);
  const [upload, setUpload] = useState<Upload | null>(null);

  const resolution = useMemo(() => (text.trim() ? detectTools(text) : null), [text]);
  const kind = useMemo(() => (text.trim() ? detectKind(text)?.kind : undefined), [text]);
  const candidates: { toolId: ToolId }[] = upload
    ? upload.url
      ? IMAGE_TOOLS.filter((id) => tools.some((tool) => tool.id === id)).map((toolId) => ({ toolId }))
      : []
    : (resolution?.candidates ?? []);
  const target = candidates[selected] ?? candidates[0];
  const counting = Boolean(target) && !stayed;

  const change = (content: string) => {
    setText(content);
    setUpload(null);
    setSelected(0);
    setStayed(false);
    setRun((n) => n + 1);
  };

  // Images (and binary files) are not text: keep the file and offer the tools that take it.
  const changeFile = (content: string, file: File) => {
    if (!isImage(file) && !looksBinary(content)) return change(content);
    change("");
    setUpload({ file, url: isImage(file) ? URL.createObjectURL(file) : null });
  };

  // Frees the preview of the previous image.
  useEffect(() => () => void (upload?.url && URL.revokeObjectURL(upload.url)), [upload]);

  // The kind the tool will read, so two-way tools open in the right direction.
  const kindFor = (id: ToolId) => resolution?.candidates.find((c) => c.toolId === id)?.kind;

  const open = (id: ToolId) => {
    if (upload) fileHandoff.put(id, upload.file);
    else handoff.put(id, text, kindFor(id));
    router.push(toolPath(id, locale));
  };

  // Opens the selected tool once the countdown ends; any edit or new selection restarts it.
  // Keyed on the id: the image candidates are rebuilt on every render.
  const targetId = target?.toolId;
  const targetKind = resolution?.candidates.find((c) => c.toolId === targetId)?.kind;
  // Time left of the current countdown. Driven from JS, not a CSS animation, so the global
  // reduced-motion rule cannot skip it: it is information, not decoration.
  const countdownKey = `${run}:${targetId}`;
  const [tick, setTick] = useState({ key: "", left: AUTO_OPEN_MS });
  const left = tick.key === countdownKey ? tick.left : AUTO_OPEN_MS;
  useEffect(() => {
    if (!counting || !targetId) return;
    const start = performance.now();
    const timer = setInterval(() => {
      const remaining = Math.max(0, AUTO_OPEN_MS - (performance.now() - start));
      setTick({ key: countdownKey, left: remaining });
      if (remaining > 0) return;
      clearInterval(timer);
      if (upload) fileHandoff.put(targetId, upload.file);
      else handoff.put(targetId, text, targetKind);
      router.push(toolPath(targetId, locale));
    }, 50);
    return () => clearInterval(timer);
  }, [counting, targetId, targetKind, countdownKey, text, upload, router, locale]);

  // Ctrl+V anywhere on the home page (with nothing focused/selected) goes to the detector.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isEditable(document.activeElement)) return;
      if (window.getSelection()?.toString()) return;
      const content = e.clipboardData?.getData("text") ?? "";
      if (!content.trim()) return;
      e.preventDefault();
      change(content);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  return (
    <section aria-labelledby="detector-title" className="rounded-xl border bg-surface-1 p-4 shadow-glow md:p-5">
      {/* On phones the two icons share the first row, one at each end, and the title goes below. */}
      <div className="mb-3 flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <Sparkles className="size-5 shrink-0 text-primary sm:size-4" aria-hidden />
        <h2
          id="detector-title"
          className="order-last basis-full font-heading text-sm font-semibold sm:order-none sm:basis-auto"
        >
          {t("detector.title")}
        </h2>
        <div className="ms-auto -me-2 flex shrink-0 items-center gap-2 sm:me-0">
          <kbd className="hidden rounded border bg-background px-1.5 font-mono text-[10px] text-muted-foreground sm:inline">
            Ctrl V
          </kbd>
          <FileOpenButton onText={changeFile} />
        </div>
      </div>
      <FileDrop onText={changeFile} className="h-40 overflow-hidden rounded-lg border focus-within:border-primary">
        {upload ? (
          <div className="flex h-full items-center gap-4 bg-editor p-4">
            {upload.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={upload.url} alt="" className="h-full max-w-[40%] rounded object-contain" />
            )}
            <p className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{upload.file.name}</p>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => change("")}
              aria-label={t("detector.clearFile")}
            >
              <X aria-hidden />
            </Button>
          </div>
        ) : (
          <CodeEditor
            value={text}
            onChange={change}
            language={(kind && LANGUAGES[kind]) ?? "plain"}
            ariaLabel={t("detector.title")}
            placeholder={t("detector.placeholder")}
            lineWrapping
          />
        )}
      </FileDrop>
      {/* Empty (and without space) until there is something to recognise. */}
      <div
        id="detector-result"
        role="status"
        className={cn("flex flex-wrap items-center gap-2 text-sm", (text.trim() || upload) && "mt-3 min-h-8")}
      >
        {!text.trim() && !upload ? null : target ? (
          <>
            <span className="text-muted-foreground">
              {upload
                ? t("detector.image", { name: upload.file.name })
                : t("detector.looksLike", { kind: t(`kinds.${resolution!.candidates[0].kind}`) })}
            </span>
            {candidates.map((c, i) => {
              const Icon = getTool(c.toolId).icon;
              return (
                <Button
                  key={c.toolId}
                  type="button"
                  size="sm"
                  variant={c === target ? "default" : "outline"}
                  aria-pressed={c === target}
                  onClick={() => open(c.toolId)}
                  // Pointing at or tabbing to another tool selects it as the countdown's target.
                  onMouseEnter={() => setSelected(i)}
                  onFocus={() => setSelected(i)}
                >
                  <Icon aria-hidden />
                  {i > 0 && t("detector.or")} {t(`tools.${c.toolId}.name`)}
                  <ArrowRight aria-hidden />
                </Button>
              );
            })}
          </>
        ) : (
          <span className="text-muted-foreground">
            {upload
              ? t("detector.binary", { name: upload.file.name })
              : kind
                ? t("detector.noToolYet", { kind: t(`kinds.${kind}`) })
                : t("detector.nothing")}
          </span>
        )}
      </div>
      {counting && target && (
        <div className="mt-3 flex items-center gap-3">
          {/* Empties as the time runs out; starts over on any edit or new selection. */}
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <div className="h-full rounded-full bg-primary" style={{ width: `${(left / AUTO_OPEN_MS) * 100}%` }} />
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {t("detector.opening", {
              tool: t(`tools.${target.toolId}.name`),
              seconds: Math.ceil(left / 1000),
            })}
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={() => setStayed(true)}>
            <X aria-hidden />
            {t("detector.cancel")}
          </Button>
        </div>
      )}
      <p className="mt-3 flex items-center gap-2 text-xs text-accent-text">
        <ShieldCheck className="size-4 shrink-0" aria-hidden />
        {t("detector.private")}
      </p>
    </section>
  );
}
