"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { ConverterTool, type ConverterDirection } from "@/components/shared/converter-tool";
import { Segmented } from "@/components/shared/toolbar-controls";
import { useToolOption } from "@/hooks/use-tool-option";
import { fail, ok } from "@/lib/utils/convert/result";
import { parseCurl, toAngular, toAxios, toCurl, toFetch } from "@/lib/utils/http/curl";
import { jsToCurl } from "@/lib/utils/http/curl-from-js";

type Target = "fetch" | "axios" | "angular";

const EXAMPLE = `curl 'https://api.example.com/v1/orders?status=paid' \\
  -H 'accept: application/json' \\
  -H 'authorization: Bearer eyJhbGciOiJIUzI1NiJ9.e30.demo' \\
  -H 'content-type: application/json' \\
  --data-raw '{"productId":42,"quantity":2,"coupon":null}' \\
  --compressed`;

const GENERATORS = { fetch: toFetch, axios: toAxios, angular: toAngular } as const;

/** The example of the reverse direction: the same request, as the code this tool generates. */
function exampleCode(target: Target): string {
  const r = parseCurl(EXAMPLE);
  return r.ok ? GENERATORS[target](r.curl) : "";
}

export default function CurlToFetch() {
  const t = useTranslations("tools.curl-to-fetch");
  const [target, setTarget] = useToolOption<Target>("curl-to-fetch", "target", "fetch", ["fetch", "axios", "angular"]);

  const convert = useCallback(
    (input: string, direction: number) => {
      if (direction === 1) {
        const r = jsToCurl(input);
        if (!r.ok) return fail(t(`errors.${r.error === "empty" ? "no-request" : r.error}`));
        const warnings = r.dynamic.length > 0 ? [t("warnings.dynamic", { values: r.dynamic.join(", ") })] : [];
        return ok(toCurl(r.curl), warnings);
      }
      const r = parseCurl(input);
      if (!r.ok) return fail(t(`errors.${r.error}`));
      const warnings = r.curl.warnings.map((w) => t(`warnings.${w}`));
      return ok(GENERATORS[target](r.curl), warnings);
    },
    [target, t],
  );

  const code: ConverterDirection["input"] = {
    label: target === "angular" ? "request.service.ts" : "request.js",
    language: target === "angular" ? "typescript" : "javascript",
  };

  return (
    <ConverterTool
      toolId="curl-to-fetch"
      directions={[
        { input: { label: "curl" }, output: code },
        // fetch, axios and HttpClient are all read back: the selector only says which one to write.
        { input: code, output: { label: "curl" } },
      ]}
      convert={convert}
      example={(direction) => (direction === 1 ? exampleCode(target) : EXAMPLE)}
      placeholder={(direction) => (direction === 1 ? t("placeholderJs") : t("placeholder"))}
      outputOptions={(direction) =>
        direction === 0 ? (
          <Segmented
            label={t("target")}
            value={target}
            onChange={setTarget}
            options={[
              { value: "fetch", label: "fetch" },
              { value: "axios", label: "axios" },
              { value: "angular", label: "Angular HttpClient" },
            ]}
          />
        ) : null
      }
    />
  );
}
