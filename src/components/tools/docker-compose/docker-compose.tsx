"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { ConverterTool } from "@/components/shared/converter-tool";
import { fail, ok } from "@/lib/utils/convert/result";
import { composeToDockerRun } from "@/lib/utils/infra/compose-to-run";
import { parseDockerRun, toCompose } from "@/lib/utils/infra/docker-compose";

const EXAMPLE = `docker run -d \\
  --name postgres \\
  -p 5432:5432 \\
  -e POSTGRES_USER=app \\
  -e POSTGRES_PASSWORD=change-me \\
  -v pgdata:/var/lib/postgresql/data \\
  --restart unless-stopped \\
  --health-cmd "pg_isready -U app" \\
  --health-interval 10s \\
  postgres:16-alpine

docker run -d --name adminer -p 8080:8080 --restart unless-stopped adminer`;

/** The example of the reverse direction: the compose file the example commands give. */
function exampleCompose(): string {
  const r = parseDockerRun(EXAMPLE);
  return r.ok ? toCompose(r.compose) : "";
}

export default function DockerCompose() {
  const t = useTranslations("tools.docker-compose");

  const convert = useCallback(
    (input: string, direction: number) => {
      if (direction === 1) {
        const r = composeToDockerRun(input);
        if (!r.ok) return fail(t(`errors.${r.error}`), r.line);
        return ok(r.output, r.ignored.length > 0 ? [t("ignoredKeys", { keys: r.ignored.join(", ") })] : []);
      }
      const r = parseDockerRun(input);
      if (!r.ok) return fail(t(`errors.${r.error}`), r.line);
      const warnings = r.compose.ignored.length > 0 ? [t("ignored", { flags: r.compose.ignored.join(" ") })] : [];
      return ok(toCompose(r.compose), warnings);
    },
    [t],
  );

  return (
    <ConverterTool
      toolId="docker-compose"
      directions={[
        { input: { label: "docker run" }, output: { label: "docker-compose.yml", language: "yaml" } },
        {
          input: { label: "docker-compose.yml", language: "yaml", kinds: ["docker-compose"] },
          output: { label: "docker run" },
        },
      ]}
      convert={convert}
      example={(direction) => (direction === 1 ? exampleCompose() : EXAMPLE)}
      placeholder={(direction) => (direction === 1 ? t("placeholderCompose") : t("placeholder"))}
    />
  );
}
