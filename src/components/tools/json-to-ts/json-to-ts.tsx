"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { ConverterTool } from "@/components/shared/converter-tool";
import { Segmented, ToolbarField, ToolbarSwitch } from "@/components/shared/toolbar-controls";
import { useDebounced } from "@/hooks/use-debounced";
import { useToolOption } from "@/hooks/use-tool-option";
import { fail } from "@/lib/utils/convert/result";
import { looksLikeTypeScript, tsToJson } from "@/lib/utils/json/ts-to-json";
import { toTypeName } from "@/lib/utils/json/type-name";
import { runQuicktype } from "@/lib/workers";

export const JSON_TYPES_EXAMPLE = `[
  {
    "id": 1,
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "roles": ["admin", "editor"],
    "address": { "city": "London", "zip": null },
    "lastLogin": "2024-05-01T10:00:00Z"
  },
  {
    "id": 2,
    "name": "Alan Turing",
    "roles": ["viewer"],
    "address": { "city": "Wilmslow", "zip": "SK9" },
    "scores": [9.5, "n/a"]
  }
]`;

const TS_EXAMPLE = `export interface User {
  id: number;
  name: string;
  email?: string;
  roles: ("admin" | "editor" | "viewer")[];
  address: Address;
  lastLogin: Date | null;
}

export interface Address {
  city: string;
  zip: string | null;
}
`;

export default function JsonToTs() {
  const t = useTranslations("tools.json-to-ts");
  const [rootName, setRootName] = useToolOption("json-to-ts", "rootName", "Root");
  const [kind, setKind] = useToolOption<"interface" | "type">("json-to-ts", "kind", "interface", ["interface", "type"]);
  const [readonly, setReadonly] = useToolOption("json-to-ts", "readonly", false);
  const [includeOptional, setIncludeOptional] = useToolOption("json-to-ts", "includeOptional", true);
  const name = useDebounced(rootName, 300);

  const convert = useCallback(
    (input: string, direction: number) => {
      if (direction === 1) return tsToJson(input, { rootName: name, includeOptional });
      // Types pasted on the JSON side: point to the other direction instead of a parse error.
      if (looksLikeTypeScript(input)) return fail(t("looksLikeTs"));
      return runQuicktype({
        json: input,
        target: "typescript",
        rootName: name,
        preferTypes: kind === "type",
        readonly,
      });
    },
    [name, kind, readonly, includeOptional, t],
  );

  return (
    <ConverterTool
      toolId="json-to-ts"
      directions={[
        {
          input: { label: "input.json", language: "json" },
          output: { label: `${toTypeName(name)}.ts`, language: "typescript" },
        },
        {
          input: { label: "types.ts", language: "typescript" },
          output: { label: "sample.json", language: "json" },
        },
      ]}
      convert={convert}
      example={(d) => (d === 0 ? JSON_TYPES_EXAMPLE : TS_EXAMPLE)}
      placeholder={(d) => (d === 0 ? t("placeholder") : t("placeholderTs"))}
      fileAccept=".json,.ts,.d.ts,application/json"
      toolbar={(d) => (
        <span className="px-1 font-mono text-xs text-accent-text">{d === 0 ? "JSON → TS" : "TS → JSON"}</span>
      )}
      outputOptions={(d) => (
        <>
          <ToolbarField label={t("rootName")} value={rootName} onChange={setRootName} />
          {d === 0 ? (
            <>
              <Segmented
                label={t("declaration")}
                value={kind}
                onChange={setKind}
                options={[
                  { value: "interface", label: "interface" },
                  { value: "type", label: "type" },
                ]}
              />
              <ToolbarSwitch label="readonly" checked={readonly} onChange={setReadonly} />
            </>
          ) : (
            <ToolbarSwitch label={t("optional")} checked={includeOptional} onChange={setIncludeOptional} />
          )}
        </>
      )}
    />
  );
}
