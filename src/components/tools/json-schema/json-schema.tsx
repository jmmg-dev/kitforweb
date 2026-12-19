"use client";

import { useCallback, useMemo } from "react";
import { CircleAlert, CircleCheck, Wand2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { CodeEditor, type EditorDiagnostic } from "@/components/shared/code-editor";
import { EditorHeader } from "@/components/shared/copy-button";
import { FileDrop, FileOpenButton } from "@/components/shared/file-drop";
import { ToolShell } from "@/components/shared/tool-shell";
import { Segmented } from "@/components/shared/toolbar-controls";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/hooks/use-debounced";
import { useToolInput } from "@/hooks/use-tool-input";
import { useToolOption } from "@/hooks/use-tool-option";
import { generateSchema, validateJsonSchema, type SchemaError } from "@/lib/utils/api/json-schema";
import { schemaToOpenApi, schemaToZod, type OpenApiVersion } from "@/lib/utils/api/schema-export";
import { analyzeJson, type JsonIssue } from "@/lib/utils/json/analyze";

type View = "validation" | "zod" | "openapi";

const syntaxIssues = (text: string): JsonIssue[] => {
  if (!text.trim()) return [];
  const analysis = analyzeJson(text);
  return analysis.ok ? [] : analysis.issues;
};

const SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["id", "email", "plan"],
  "properties": {
    "id": { "type": "integer", "minimum": 1 },
    "email": { "type": "string", "format": "email" },
    "plan": { "enum": ["free", "pro", "team"] },
    "seats": { "type": "integer", "minimum": 1, "maximum": 500 }
  },
  "additionalProperties": false
}`;

const DATA = `{
  "id": 42,
  "email": "ada@example",
  "plan": "enterprise",
  "seats": 0,
  "trial": true
}`;

export default function JsonSchemaTool() {
  const t = useTranslations("tools.json-schema");
  const tc = useTranslations("common");
  const tj = useTranslations("jsonErrors");
  const [schema, setSchema] = useToolInput("json-schema", "");
  const [data, setData] = useToolInput("json-schema", "", { field: "data" });
  const s = useDebounced(schema, 250);
  const d = useDebounced(data, 250);
  const result = useMemo(() => (s.trim() && d.trim() ? validateJsonSchema(s, d) : null), [s, d]);
  const [view, setView] = useToolOption<View>("json-schema", "view", "validation", ["validation", "zod", "openapi"]);
  const [openapiVersion, setOpenapiVersion] = useToolOption<OpenApiVersion>("json-schema", "openapiVersion", "3.1", [
    "3.1",
    "3.0",
  ]);
  // The schema exported to Zod or OpenAPI: it only needs the schema, not the data.
  const exported = useMemo(() => {
    if (view === "validation" || !s.trim()) return null;
    return view === "zod" ? schemaToZod(s) : schemaToOpenApi(s, openapiVersion);
  }, [view, s, openapiVersion]);

  // Ajv only speaks English: rebuild each message from its keyword and params.
  const errorMessage = useCallback(
    (e: SchemaError): string => {
      const name =
        e.keyword === "false schema"
          ? "falseSchema"
          : e.keyword === "contains" && e.params.max !== undefined
            ? "containsRange"
            : e.keyword;
      const key = `validation.${name}`;
      if (!t.has(key)) return e.message;
      const params = { ...e.params };
      if (e.keyword === "type") {
        params.type = String(e.params.type)
          .split(",")
          .map((type) => (t.has(`types.${type}`) ? t(`types.${type}`) : type))
          .join(t("types.or"));
      }
      return t(key, params);
    },
    [t],
  );

  // Syntax errors are marked in the editor that has them, even while the other one is empty.
  const schemaIssues = useMemo(() => syntaxIssues(s), [s]);
  const dataIssues = useMemo(() => syntaxIssues(d), [d]);
  const toDiagnostics = useCallback(
    (issues: JsonIssue[]): EditorDiagnostic[] =>
      issues.map((i) => ({ from: i.offset, to: i.offset + i.length, message: tj(i.code) })),
    [tj],
  );
  const schemaDiagnostics = useMemo(() => toDiagnostics(schemaIssues), [schemaIssues, toDiagnostics]);

  const diagnostics = useMemo<EditorDiagnostic[]>(
    () =>
      dataIssues.length > 0
        ? toDiagnostics(dataIssues)
        : result?.ok && !result.valid
          ? result.errors
              .filter((e) => e.offset !== undefined)
              .map((e) => ({
                from: e.offset!,
                to: e.offset! + (e.length ?? 1),
                message: `${e.path}: ${errorMessage(e)}`,
              }))
          : [],
    [dataIssues, result, toDiagnostics, errorMessage],
  );
  // The first syntax error of the editor that failed to parse, in the user's language.
  const syntaxError = result && !result.ok ? (result.error === "data" ? dataIssues : schemaIssues)[0] : undefined;

  const generate = () => {
    const g = generateSchema(data);
    if (g.ok) setSchema(g.schema);
  };

  return (
    <ToolShell
      toolId="json-schema"
      inputLabel={`${t("schema")} · ${t("data")}`}
      outputLabel={view === "zod" ? "schema.ts" : view === "openapi" ? "openapi.yaml" : t("result")}
      onExample={() => {
        setSchema(SCHEMA);
        setData(DATA);
      }}
      onClear={() => {
        setSchema("");
        setData("");
      }}
      // The errors when the data fails (nothing when it is valid), or the generated Zod / OpenAPI code.
      outputCopy={
        view !== "validation"
          ? exported?.ok
            ? exported.code
            : ""
          : result?.ok && !result.valid
            ? result.errors.map((e) => `${e.path}: ${errorMessage(e)}`).join("\n")
            : ""
      }
      toolbar={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={generate} disabled={!data.trim()}>
            <Wand2 />
            {t("generate")}
          </Button>
          <Segmented
            label={t("view")}
            value={view}
            options={(["validation", "zod", "openapi"] as const).map((v) => ({ value: v, label: t(`views.${v}`) }))}
            onChange={setView}
          />
        </>
      }
      outputActions={
        view === "openapi" && (
          <Segmented
            label={t("openapiVersion")}
            value={openapiVersion}
            options={[
              { value: "3.1", label: "3.1" },
              { value: "3.0", label: "3.0" },
            ]}
            onChange={setOpenapiVersion}
          />
        )
      }
      input={
        <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-2">
          <div className="flex min-h-0 flex-col border-b">
            <EditorHeader
              label="schema.json"
              copy={schema}
              actions={<FileOpenButton accept=".json,application/json" onText={setSchema} />}
            />
            <FileDrop onText={setSchema} className="min-h-0 flex-1">
              <CodeEditor
                value={schema}
                onChange={setSchema}
                language="json"
                diagnostics={schemaDiagnostics}
                ariaLabel={t("schema")}
                placeholder={t("schemaPlaceholder")}
              />
            </FileDrop>
          </div>
          <div className="flex min-h-0 flex-col">
            <EditorHeader
              label="data.json"
              copy={data}
              actions={<FileOpenButton accept=".json,application/json" onText={setData} />}
            />
            <FileDrop onText={setData} className="min-h-0 flex-1">
              <CodeEditor
                value={data}
                onChange={setData}
                language="json"
                diagnostics={diagnostics}
                ariaLabel={t("data")}
                placeholder={t("dataPlaceholder")}
              />
            </FileDrop>
          </div>
        </div>
      }
      output={
        view !== "validation" ? (
          !exported ? (
            <p className="p-4 text-sm text-muted-foreground">{t("exportHint")}</p>
          ) : !exported.ok ? (
            <p role="alert" className="flex items-start gap-2 p-4 text-sm text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t(`exportErrors.${exported.error}`)}
            </p>
          ) : (
            <CodeEditor
              value={exported.code}
              readOnly
              language={view === "zod" ? "typescript" : "yaml"}
              ariaLabel={view === "zod" ? "schema.ts" : "openapi.yaml"}
            />
          )
        ) : !result ? (
          <p className="p-4 text-sm text-muted-foreground">{t("hint")}</p>
        ) : !result.ok ? (
          <p role="alert" className="flex items-start gap-2 p-4 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {t(`errors.${result.error}`)}
              {result.line !== undefined && (
                <span className="ms-2 font-mono text-xs text-muted-foreground">
                  {tc("position", { line: result.line, column: result.column ?? 1 })}
                </span>
              )}
              <span className="mt-1 block text-xs">{syntaxError ? tj(syntaxError.code) : result.message}</span>
            </span>
          </p>
        ) : result.valid ? (
          <p role="status" className="flex items-center gap-2 p-4 text-sm text-success">
            <CircleCheck className="size-4" aria-hidden />
            {t("valid")}
          </p>
        ) : (
          <div>
            <p role="status" className="flex items-center gap-2 border-b px-3 py-2 text-sm text-destructive">
              <CircleAlert className="size-4" aria-hidden />
              {t("invalid", { count: result.errors.length })}
            </p>
            <ol className="divide-y" data-testid="schema-errors">
              {result.errors.map((e, i) => (
                <li key={i} className="space-y-0.5 px-3 py-2">
                  <p className="font-mono text-[13px] text-[var(--syntax-key)]">
                    {e.path}
                    {e.line !== undefined && (
                      <span className="ms-2 text-xs text-muted-foreground">
                        {tc("position", { line: e.line, column: e.column ?? 1 })}
                      </span>
                    )}
                  </p>
                  <p className="text-sm">{errorMessage(e)}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{e.keyword}</p>
                </li>
              ))}
            </ol>
          </div>
        )
      }
    />
  );
}
