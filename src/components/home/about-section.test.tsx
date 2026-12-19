import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import es from "@/i18n/messages/es.json";
import { site } from "@/config/site";
import { AboutSection } from "./about-section";

// Server translations with the real Spanish texts; `rich` swaps <b>…</b> for the given renderer.
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => {
    const messages = (es as unknown as Record<string, Record<string, string>>)[namespace];
    const t = (key: string) => messages[key] ?? `${namespace}.${key}`;
    t.rich = (key: string, tags: { b: (chunks: ReactNode) => ReactNode }) =>
      messages[key].split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <span key={i}>{tags.b(part)}</span> : part));
    return t;
  },
}));

describe("AboutSection", () => {
  it("presents the author, their links and the project", async () => {
    render(await AboutSection());

    const section = screen.getByRole("region", { name: "Sobre el proyecto" });
    expect(section).toHaveAttribute("id", "about");
    expect(screen.getByRole("img", { name: site.author.name })).toBeInTheDocument();
    expect(screen.getByText("Solution Architect")).toBeInTheDocument();

    const link = (name: string) => screen.getByRole("link", { name });
    expect(link("LinkedIn")).toHaveAttribute("href", site.author.linkedin);
    expect(link("GitHub")).toHaveAttribute("href", "https://github.com/jmmg-dev/kitforweb");
    expect(link("jmmg.dev")).toHaveAttribute("href", "https://jmmg.dev");
    for (const name of ["LinkedIn", "GitHub", "jmmg.dev"]) expect(link(name)).toHaveAttribute("target", "_blank");

    expect(screen.getByText("Sin anuncios, sin cuentas, código abierto.").tagName).toBe("STRONG");
    expect(section).toHaveTextContent("entorno de trabajo para desarrolladores con la interfaz de un IDE");
    // No Ko-fi button or "spare time" paragraph in this section.
    expect(screen.queryByRole("link", { name: /ko-fi|café/i })).not.toBeInTheDocument();
    expect(section.querySelectorAll("p")).toHaveLength(4);

    const person = JSON.parse(section.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(person).toMatchObject({ "@type": "Person", name: site.author.name, jobTitle: "Solution Architect" });
  });
});
