import { describe, expect, it } from "vitest";
import { translated } from "./result";

const namespace = (messages: Record<string, string>) =>
  Object.assign((key: string, params?: object) => `${messages[key]} ${JSON.stringify(params ?? {})}`, {
    has: (key: string) => key in messages,
  });

describe("translated", () => {
  const namespaces = [namespace({ a: "uno" }), namespace({ b: "dos" })];

  it("translates the code with its values, in the namespace that has it", () => {
    expect(translated({ text: "two", code: "b", params: { n: 2 } }, namespaces)).toBe('dos {"n":2}');
  });

  it("keeps the original text without a code or a translation", () => {
    expect(translated("plain", namespaces)).toBe("plain");
    expect(translated({ text: "no code" }, namespaces)).toBe("no code");
    expect(translated({ text: "unknown", code: "z" }, namespaces)).toBe("unknown");
  });
});
