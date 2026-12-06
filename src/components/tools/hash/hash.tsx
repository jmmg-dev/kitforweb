"use client";

import { useMemo, useRef, useState } from "react";
import { CircleCheck, CircleX, FileUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { CodeEditor } from "@/components/shared/code-editor";
import { CopyButton } from "@/components/shared/copy-button";
import { ToolShell } from "@/components/shared/tool-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppLocale } from "@/hooks/use-app-locale";
import { useDebounced } from "@/hooks/use-debounced";
import { useSettled } from "@/hooks/use-settled";
import { useToolInput } from "@/hooks/use-tool-input";
import { handoff } from "@/lib/handoff";
import { findMatch, hashAll, sriFromDigest } from "@/lib/utils/crypto/hash";
import { formatBytes } from "@/lib/utils/format/bytes";
import { cn } from "cn";

const EXAMPLE = "The quick brown fox jumps over the lazy dog";

export default function HashTool() {
  const t = useTranslations("tools.hash");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  // A checksum pasted on the home page arrives as the expected hash, ready to verify a file or text.
  const handedDigest = handoff.peekKind("hash") === "hex-digest" ? handoff.peek("hash")?.trim() : undefined;
  const [text, setText] = useToolInput("hash", "", { skipHandoff: handedDigest !== undefined });
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [expected, setExpected] = useState(handedDigest ?? "");
  const fileInput = useRef<HTMLInputElement>(null);
  const debounced = useDebounced(text, 150);

  const pending = useMemo(
    () => (file ? hashAll(file.bytes) : debounced ? hashAll(debounced) : null),
    [file, debounced],
  );
  const { value: digests } = useSettled(pending);
  const match = digests && expected.trim() ? findMatch(digests, expected) : null;

  return (
    <ToolShell
      toolId="hash"
      inputLabel={file ? file.name : t("input")}
      outputLabel={t("hashes")}
      onExample={() => {
        setFile(null);
        setText(EXAMPLE);
      }}
      onClear={() => {
        setFile(null);
        setText("");
        setExpected("");
      }}
      inputCopy={text}
      // No copy in the output header: every hash and format has its own copy button.
      inputActions={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => fileInput.current?.click()}
            aria-label={t("hashFile")}
          >
            <FileUp />
            <span className="hidden lg:inline">{t("hashFile")}</span>
          </Button>
          <input
            ref={fileInput}
            type="file"
            className="hidden"
            tabIndex={-1}
            aria-hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
              e.target.value = "";
            }}
          />
        </>
      }
      input={
        <div className="flex h-full min-h-0 flex-col">
          <div className="min-h-0 flex-1">
            {file ? (
              <div className="space-y-3 p-4 text-sm">
                <p className="font-mono">
                  {file.name} · {formatBytes(file.bytes.length, locale)}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={() => setFile(null)}>
                  {tc("clear")}
                </Button>
              </div>
            ) : (
              <CodeEditor
                value={text}
                onChange={setText}
                lineWrapping
                ariaLabel={t("input")}
                placeholder={t("placeholder")}
              />
            )}
          </div>
          <div className="shrink-0 space-y-1.5 border-t bg-surface-1 p-3">
            <Label htmlFor="hash-expected" className="text-xs">
              {t("expected")}
            </Label>
            <Input
              id="hash-expected"
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              placeholder="sha256 / sha384-… / md5"
              className="h-8 font-mono text-xs"
              spellCheck={false}
            />
          </div>
        </div>
      }
      output={
        !digests ? (
          <p className="p-4 text-sm text-muted-foreground">{tc("emptyHint")}</p>
        ) : (
          <div>
            {expected.trim() && (
              <p
                role="status"
                className={`flex items-center gap-2 border-b px-3 py-2 text-sm ${match ? "text-success" : "text-destructive"}`}
              >
                {match ? <CircleCheck className="size-4" aria-hidden /> : <CircleX className="size-4" aria-hidden />}
                {match ? t("matches", { algorithm: match }) : t("noMatch")}
              </p>
            )}
            <ul aria-label={t("hashes")}>
              {digests.map((d) => {
                // Every encoding at once: a published checksum can be in any of them, so it can be compared by eye.
                const rows: [label: string, value: string, testId: string][] = [
                  ["Hex", d.hex, `digest-${d.algorithm}`],
                  ["Base64", d.base64, `digest-${d.algorithm}-base64`],
                ];
                const sri = sriFromDigest(d);
                if (sri) rows.push(["SRI", sri, `digest-${d.algorithm}-sri`]);
                return (
                  <li
                    key={d.algorithm}
                    aria-current={match === d.algorithm || undefined}
                    className={cn(
                      "space-y-1 border-b px-3 py-2.5 last:border-b-0",
                      match === d.algorithm && "bg-success/10 shadow-[inset_3px_0_0] shadow-success",
                    )}
                  >
                    <h3 className="font-mono text-xs font-semibold text-accent-text">{d.algorithm}</h3>
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3">
                      {rows.map(([label, value, testId]) => (
                        <div key={label} className="contents">
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd data-testid={testId} className="font-mono text-[13px] break-all">
                            {value}
                          </dd>
                          <dd>
                            <CopyButton
                              text={value}
                              size="icon-sm"
                              ariaLabel={tc("copyNamed", { name: `${d.algorithm} ${label}` })}
                            />
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {(d.algorithm === "MD5" || d.algorithm === "SHA-1") && (
                      <p className="text-xs text-warning">{t("weak")}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )
      }
    />
  );
}
