import { expect, test } from "@playwright/test";

test("mobile: bottom navigation opens the explorer and panels stack", async ({ page }) => {
  await page.goto("/en/json-formatter");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  // Home shows the brand icon instead of a generic house.
  await expect(nav.getByRole("link", { name: "Home" }).locator('img[src="/icon.svg"]')).toBeVisible();
  await nav.getByRole("button", { name: "Search" }).click();
  await page.getByRole("complementary").getByRole("link", { name: "JWT Decoder" }).click();
  await expect(page).toHaveURL(/\/en\/jwt-decoder$/);
  await expect(page.getByRole("complementary")).toBeHidden();
  const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalScroll).toBe(false);
});

const JSON_FORMATTER = [
  ["en", "json-formatter", "Example"],
  ["es", "formatear-json", "Ejemplo"],
  ["fr", "formater-json", "Exemple"],
  ["pt", "formatar-json", "Exemplo"],
] as const;

for (const [locale, slug, example] of JSON_FORMATTER) {
  test(`mobile (${locale}): a tool loads its example and shows the result`, async ({ page }) => {
    await page.goto(`/${locale}/${slug}`);
    await expect(page.locator("html")).toHaveAttribute("lang", new RegExp(`^${locale}`));
    await page.getByRole("button", { name: example, exact: true }).click();
    await expect(page.getByRole("region", { name: "output.json" }).locator(".cm-content").first()).toContainText(
      '"name": "kitforweb"',
    );
    const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasHorizontalScroll).toBe(false);
  });
}
