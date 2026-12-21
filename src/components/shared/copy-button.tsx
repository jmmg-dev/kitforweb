"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

interface CopyButtonProps {
  text: string | (() => string);
  label?: string;
  variant?: "default" | "ghost" | "outline" | "secondary";
  size?: "xs" | "sm" | "default" | "icon-sm" | "icon-xs";
  disabled?: boolean;
  className?: string;
  /** Accessible name when it says more than the visible label ("Copy input.json"). */
  ariaLabel?: string;
}

export function CopyButton({
  text,
  label,
  variant = "ghost",
  size = "sm",
  disabled,
  className,
  ariaLabel,
}: CopyButtonProps) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(id);
  }, [copied]);

  // Nothing to copy, no button: a click that copies an empty string looks broken.
  // A function is read on click, so callers pass one only when there is something to copy.
  if (typeof text === "string" && !text.trim()) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(typeof text === "function" ? text() : text);
      setCopied(true);
    } catch {
      // Clipboard denied: nothing to do, the text is still selectable.
    }
  };

  const content = label ?? t("copy");
  const iconOnly = size === "icon-sm" || size === "icon-xs";
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={copy}
      disabled={disabled}
      aria-label={ariaLabel ?? (iconOnly ? content : undefined)}
      title={ariaLabel ?? (iconOnly ? (copied ? t("copied") : content) : undefined)}
      className={cn("touch-target", className)}
    >
      {copied ? <Check className="text-success" /> : <Copy />}
      {/* On phones "Copy" is only its icon; a label that says more ("Copy without…") stays. */}
      {!iconOnly && <span className={label ? undefined : "max-md:sr-only"}>{copied ? t("copied") : content}</span>}
      <span className="sr-only" aria-live="polite">
        {copied ? t("copied") : ""}
      </span>
    </Button>
  );
}

/**
 * The copy button of a code block: a quiet "Copy" in the block's header bar.
 * Its accessible name says which block ("Copy input.json"), so several on a
 * page stay apart.
 */
export function CodeCopyButton({ text, name }: { text: string | (() => string); name: string }) {
  const t = useTranslations("common");
  return (
    <CopyButton
      text={text}
      size="xs"
      ariaLabel={t("copyNamed", { name })}
      className="text-muted-foreground hover:text-foreground"
    />
  );
}

/**
 * The header bar of one editor inside a panel that holds several (original and
 * modified, schema and data…): its file name and its copy button.
 */
export function EditorHeader({
  label,
  copy,
  actions,
}: {
  label: string;
  copy?: string | (() => string);
  /** Extra buttons before the copy one, e.g. open file. */
  actions?: ReactNode;
}) {
  return (
    // Same as the panel headers of ToolShell: the label shrinks first, then the buttons wrap
    <div className="touch-bar flex min-h-7 shrink-0 items-center justify-between gap-2 bg-surface-1 ps-3 pe-1.5 max-md:py-1">
      <span className="min-w-0 shrink-[999] truncate font-mono text-[11px] text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-1">
        {actions}
        {copy !== undefined && <CodeCopyButton text={copy} name={label} />}
      </div>
    </div>
  );
}
