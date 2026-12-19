import { describe, expect, it } from "vitest";
import { preferredLocale } from "./negotiate";

describe("preferredLocale", () => {
  it.each([
    ["es", "fr", "es"],
    ["xx", "fr-CA,en;q=0.5", "fr"],
    [undefined, "de, en;q=0.4, pt-BR;q=0.8", "pt"],
    [undefined, "es;q=oops, fr;q=0.1", "fr"],
    [undefined, "de", "en"],
    [undefined, null, "en"],
  ] as const)("cookie %s and header %s give %s", (cookie, header, expected) => {
    expect(preferredLocale(cookie, header)).toBe(expected);
  });
});
