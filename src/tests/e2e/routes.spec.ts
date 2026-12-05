import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const LOCALES = ["en", "es", "fr", "pt"] as const;

const NOT_FOUND = {
  en: { title: "This page doesn't exist", back: "Back to home" },
  es: { title: "Esta página no existe", back: "Volver al inicio" },
  fr: { title: "Cette page n'existe pas", back: "Retour à l'accueil" },
  pt: { title: "Esta página não existe", back: "Voltar ao início" },
} as const;

/** Paths of every page in the sitemap served by the build, so a new page is covered on its own. */
async function sitemapPaths(page: Page): Promise<string[]> {
  const res = await page.request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  return [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url!).pathname);
}

/** Records console errors, uncaught exceptions and failed same-origin requests. */
function watchErrors(page: Page, origin: string): string[] {
  const errors: string[] = [];
  const own = (url: string) => url.startsWith(origin);
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`exception: ${err.message}`));
  page.on("requestfailed", (req) => {
    // Aborted prefetches when the page changes are not failures.
    if (own(req.url()) && req.failure()?.errorText !== "net::ERR_ABORTED") {
      errors.push(`request: ${req.url()} ${req.failure()?.errorText}`);
    }
  });
  page.on("response", (res) => {
    if (own(res.url()) && res.status() >= 400) errors.push(`response: ${res.status()} ${res.url()}`);
  });
  return errors;
}

/** Serious and critical WCAG A/AA violations, one line each. */
async function a11yViolations(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

for (const locale of LOCALES) {
  test(`every ${locale} page in the sitemap loads cleanly and passes axe`, async ({ page, baseURL }) => {
    const paths = (await sitemapPaths(page)).filter((p) => p === `/${locale}` || p.startsWith(`/${locale}/`));
    // Home, about and at least one tool.
    expect(paths.length).toBeGreaterThan(2);
    test.setTimeout(paths.length * 20_000);

    const errors = watchErrors(page, new URL(baseURL!).origin);
    for (const path of paths) {
      await test.step(path, async () => {
        errors.length = 0;
        const res = await page.goto(path, { waitUntil: "networkidle" });
        expect(res?.status(), path).toBe(200);
        await expect(page.locator("h1:visible"), path).toHaveCount(1);
        expect((await page.title()).trim(), path).not.toBe("");
        expect.soft(await a11yViolations(page), path).toEqual([]);
        expect.soft(errors, path).toEqual([]);
      });
    }
  });

  for (const path of [`/${locale}/this-page-does-not-exist`, `/${locale}/no/such/page`]) {
    test(`${path} answers a real 404 with the error page in its language`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(404);
      await expect(page.locator("html")).toHaveAttribute("lang", new RegExp(`^${locale}`));
      await expect(page.getByText("404", { exact: true })).toBeVisible();
      await expect(page.locator("h1:visible")).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1, name: NOT_FOUND[locale].title })).toBeVisible();
      await page.getByRole("link", { name: NOT_FOUND[locale].back }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}$`));
    });
  }
}

for (const path of ["/nope", "/xx/json-formatter", "/this/does/not/exist"]) {
  test(`${path}, outside any locale, answers a real 404 with the global error page`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  });
}
