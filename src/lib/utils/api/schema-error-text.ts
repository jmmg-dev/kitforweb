import type { Translator } from "../convert/result";
import type { SchemaError } from "./json-schema";

/**
 * Ajv only speaks English: rebuilds its message from the keyword and the params.
 * `t` reads the messages of the JSON Schema tool.
 */
export function schemaErrorText(e: SchemaError, t: Translator): string {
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
}
