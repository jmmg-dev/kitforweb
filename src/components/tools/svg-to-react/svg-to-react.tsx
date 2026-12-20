"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { ConverterTool } from "@/components/shared/converter-tool";
import { ToolbarField, ToolbarSwitch } from "@/components/shared/toolbar-controls";
import { useToolOption } from "@/hooks/use-tool-option";
import { brandExamples, exampleText } from "@/lib/examples";
import { fail, ok } from "@/lib/utils/convert/result";
import { DEFAULT_REACT_OPTIONS, svgToReact, type SvgToReactOptions } from "@/lib/utils/image/svg-to-react";
import { jsxToHtml } from "@/lib/utils/text/jsx-to-html";

export default function SvgToReact() {
  const t = useTranslations("tools.svg-to-react");
  const [options, setOptions] = useToolOption<SvgToReactOptions>("svg-to-react", "options", {
    ...DEFAULT_REACT_OPTIONS,
    name: "LogoIcon",
  });
  const set = <K extends keyof SvgToReactOptions>(k: K, v: SvgToReactOptions[K]) =>
    setOptions((o) => ({ ...o, [k]: v }));

  const convert = useCallback(
    (input: string, direction: number) => {
      if (direction === 1) {
        const back = jsxToHtml(input, { mode: "svg" });
        if (!back.ok)
          return fail(
            t(
              `errors.${back.error === "no-jsx" || back.error === "empty" || back.error === "not-svg" ? "no-svg-jsx" : back.error}`,
            ),
          );
        return ok(
          back.output,
          back.warnings.filter((w) => w !== "spread").map((w) => t(`warnings.${w}`)),
        );
      }
      const r = svgToReact(input, options);
      if (!r.ok) return fail(t(`errors.${r.error}`));
      const warnings =
        options.currentColor && r.colors.length > 1 ? [t("multicolor", { colors: r.colors.join(", ") })] : [];
      return ok(r.output, warnings);
    },
    [options, t],
  );

  return (
    <ConverterTool
      toolId="svg-to-react"
      directions={[
        {
          input: { label: "icon.svg", language: "xml" },
          output: {
            label: `${options.name || "Icon"}.${options.typescript ? "tsx" : "jsx"}`,
            language: options.typescript ? "tsx" : "jsx",
          },
        },
        {
          input: {
            label: `${options.name || "Icon"}.${options.typescript ? "tsx" : "jsx"}`,
            language: options.typescript ? "tsx" : "jsx",
          },
          output: { label: "icon.svg", language: "xml" },
        },
      ]}
      convert={convert}
      example={async (direction) => {
        // The brand icon has three colors: keep them instead of collapsing to currentColor.
        set("currentColor", false);
        const svg = await exampleText(brandExamples.icon);
        if (direction === 0) return svg;
        // Reverse: the same icon as the component this tool writes.
        const r = svgToReact(svg, { ...options, currentColor: false });
        return r.ok ? r.output : "";
      }}
      placeholder={(direction) => (direction === 1 ? t("placeholderReact") : t("placeholder"))}
      fileAccept=".svg,.jsx,.tsx,image/svg+xml"
      outputOptions={(direction) =>
        // The options only shape the component that is written.
        direction === 1 ? null : (
          <>
            <ToolbarField
              label={t("componentName")}
              value={options.name}
              onChange={(v) => set("name", v)}
              width="w-28"
            />
            <ToolbarSwitch label="TypeScript" checked={options.typescript} onChange={(v) => set("typescript", v)} />
            <ToolbarSwitch
              label="currentColor"
              checked={options.currentColor}
              onChange={(v) => set("currentColor", v)}
            />
            <ToolbarSwitch label={t("size")} checked={options.sizeProp} onChange={(v) => set("sizeProp", v)} />
            <ToolbarSwitch label="memo" checked={options.memo} onChange={(v) => set("memo", v)} />
          </>
        )
      }
    />
  );
}
