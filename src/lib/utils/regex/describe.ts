import type { Translator } from "../convert/result";
import type { RegexNode } from "./blocks";
import { describeQuantifier } from "./explain";

/** What a part of a regex matches, in words. `t` reads the shared "regex" messages. */
export function describeNode(node: RegexNode, t: Translator): string {
  let text: string;
  switch (node.type) {
    case "literal":
      text = t("explain.literal", { value: node.value });
      break;
    case "charset":
      text = t(node.negate ? "explain.charsetNegated" : "explain.charset", { chars: node.chars });
      break;
    case "group":
      text = node.capture
        ? node.name
          ? t("explain.groupNamed", { name: node.name })
          : t("explain.groupCapture")
        : t("explain.groupPlain");
      break;
    case "alt":
      text = t("explain.alt", { count: node.branches.length });
      break;
    case "raw":
      text = t("explain.raw", { source: node.source });
      break;
    default:
      text = t(`explain.${node.type}`);
  }
  const q = describeQuantifier(node.quantifier);
  if (q) {
    text += ` — ${t(`quantifier.${q.kind}`, { min: q.min, max: q.max ?? 0 })}`;
    if (node.quantifier?.lazy) text += ` (${t("quantifier.lazy")})`;
  }
  return text;
}
