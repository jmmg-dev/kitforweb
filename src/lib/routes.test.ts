import { describe, expect, it } from "vitest";
import { aboutPath, homePath, mcpPath, supportPath, switchLocalePath, toolFromPath, toolPath } from "./routes";
import { absoluteUrl, alternates, jsonLd, logoImage, openGraph, twitter } from "./seo";
import { site } from "@/config/site";

describe("routes", () => {
  it("builds paths for every page kind", () => {
    expect(homePath("es")).toBe("/es");
    expect(aboutPath("fr")).toBe("/fr#about");
    expect(supportPath("fr")).toBe("/fr#support");
    expect(mcpPath("pt")).toBe("/pt/mcp");
    expect(toolPath("base64", "en")).toBe("/en/base64-encode-decode");
  });

  it("switches the language of the current page", () => {
    expect(switchLocalePath("/en/base64-encode-decode", "es")).toBe(toolPath("base64", "es"));
    expect(switchLocalePath("/en/mcp", "fr")).toBe("/fr/mcp");
    expect(switchLocalePath("/en/unknown", "es")).toBe("/es");
    expect(switchLocalePath("/xx/base64", "es")).toBe("/es");
    expect(switchLocalePath("/en", "es")).toBe("/es");
    expect(switchLocalePath("/", "fr")).toBe("/fr");
  });

  it("finds the tool of a path", () => {
    expect(toolFromPath("/en/base64-encode-decode")).toBe("base64");
    expect(toolFromPath("/en/nope")).toBeUndefined();
    expect(toolFromPath("/xx/base64-encode-decode")).toBeUndefined();
    expect(toolFromPath("/en")).toBeUndefined();
  });
});

describe("seo", () => {
  it("writes canonical and hreflang alternates", () => {
    const a = alternates("es", (l) => `/${l}/x`);
    expect(a?.canonical).toBe(absoluteUrl("/es/x"));
    expect(a?.languages).toMatchObject({ "x-default": `${site.url}/en/x` });
    expect(Object.keys(a?.languages ?? {})).toHaveLength(5);
  });

  it("builds Open Graph, Twitter and logo data", () => {
    expect(openGraph("fr", { title: "T", description: "D", url: "u" })).toMatchObject({
      title: "T",
      siteName: site.name,
      locale: "fr_FR",
      alternateLocale: ["en_US", "es_ES", "pt_BR"],
    });
    expect(twitter({ title: "T", description: "D" })).toEqual({
      card: "summary_large_image",
      title: "T",
      description: "D",
    });
    expect(logoImage()).toMatchObject({ "@type": "ImageObject", width: 512 });
  });

  it("escapes JSON-LD for a script tag", () => {
    expect(jsonLd({ a: "</script>" })).toBe('{"a":"\\u003c/script>"}');
  });
});
