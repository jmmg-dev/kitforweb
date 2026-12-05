import { describe, expect, it } from "vitest";
import type { ReactElement } from "react";
import { brand, loadOgFonts, loadWordmarkSrc, ogCard } from "./og-card";

type El = ReactElement<{ style?: Record<string, unknown>; children?: unknown; src?: string }>;
const kids = (el: El) => [el.props.children].flat(3).filter(Boolean) as El[];

describe("og card", () => {
  it("loads the fonts and the wordmark from disk", () => {
    const fonts = loadOgFonts();
    expect(fonts.map((f) => f.weight)).toEqual([400, 700]);
    expect(fonts[0].data.length).toBeGreaterThan(1000);
    expect(loadWordmarkSrc()).toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it("fits a short title on one line and keeps slogans together", () => {
    const card = ogCard({ title: "JSON", subtitle: "Format", footer: "kitforweb.com", wordmarkSrc: "data:x" }) as El;
    expect(card.props.style?.backgroundColor).toBe(brand.background);
    const [logo, body, footer] = kids(card);
    expect(logo.props.src).toBe("data:x");
    const [title, subtitle] = kids(body);
    expect(title.props.style?.fontSize).toBe(84);
    expect(kids(subtitle)).toEqual(["Format"]);
    expect(kids(footer)[0]).toBe("kitforweb.com");

    const slogan = ogCard({
      title: "One kit. Every tool. Zero uploads.",
      subtitle: "",
      footer: "",
      wordmarkSrc: "",
    }) as El;
    const [, sloganBody] = kids(slogan);
    const sloganTitle = kids(sloganBody)[0];
    expect(sloganTitle.props.style?.fontSize).toBe(56);
    expect(kids(sloganTitle).map((s) => s.props.style)).toEqual([
      { whiteSpace: "nowrap" },
      { whiteSpace: "nowrap" },
      { whiteSpace: "nowrap" },
    ]);
    expect(kids(sloganBody)).toHaveLength(1);
  });
});
