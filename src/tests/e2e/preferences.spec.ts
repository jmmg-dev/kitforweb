import { expect, test, type Page } from "@playwright/test";

const html = (page: Page) => page.locator("html");

/** Goes to another tool the way the user would: explorer on desktop, bottom navigation on phones. */
async function goToTool(page: Page, isMobile: boolean, name: string) {
  if (isMobile) {
    await page
      .getByRole("navigation", { name: /^(Main navigation|Navegación principal)$/ })
      .getByRole("button", { name: /^(Search|Buscar)$/ })
      .click();
  }
  await page.getByRole("complementary").getByRole("link", { name }).click();
}

/** Settings: bottom navigation on phones; on desktop, the Ctrl+K palette (the rail only has it when collapsed). */
async function openSettings(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Settings" }).click();
  } else {
    await page.keyboard.press("Control+k");
    await page.getByRole("option", { name: "Settings" }).click();
  }
}

test("the theme is kept when navigating and reloading", async ({ page, isMobile }) => {
  await page.goto("/en/json-formatter");
  await expect(html(page)).toHaveClass(/\bdark\b/);
  await page.getByRole("contentinfo").getByRole("button", { name: "Light" }).click();
  await expect(html(page)).not.toHaveClass(/\bdark\b/);

  await goToTool(page, isMobile, "JWT Decoder");
  await expect(page).toHaveURL(/\/en\/jwt-decoder$/);
  await expect(html(page)).not.toHaveClass(/\bdark\b/);

  await page.reload();
  await expect(html(page)).not.toHaveClass(/\bdark\b/);
  await expect(page.getByRole("contentinfo").getByRole("button", { name: "Dark" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("button", { name: "Dark" }).click();
  await expect(html(page)).toHaveClass(/\bdark\b/);
});

test("the chosen language is kept when navigating to another tool", async ({ page, isMobile }) => {
  await page.goto("/en/json-formatter");
  await page
    .getByRole("contentinfo")
    .getByRole("button", { name: /^Language/ })
    .click();
  await page.getByRole("link", { name: /Español/ }).click();
  await expect(page).toHaveURL(/\/es\/formatear-json$/);

  await goToTool(page, isMobile, "Decodificador JWT");
  await expect(page).toHaveURL(/\/es\/decodificador-jwt$/);
  await expect(page.locator("html")).toHaveAttribute("lang", /^es/);
});

test("'Remember my last input' keeps the input after reloading, and forgets it when off", async ({
  page,
  isMobile,
}) => {
  const input = page.getByRole("region", { name: "input.json" }).locator(".cm-content").first();
  await page.goto("/en/json-formatter");
  await page.getByRole("button", { name: "Example" }).click();
  await expect(input).toContainText('"name"');
  // The input is saved shortly after typing (debounced): wait for it, as a user would before leaving.
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith("input:json-format:main"))))
    .toBe(true);

  await page.reload();
  await expect(input).toContainText('"name"');

  await openSettings(page, isMobile);
  const remember = page.getByRole("switch", { name: "Remember my last input" });
  await expect(remember).toBeChecked();
  await remember.click();
  await expect(remember).not.toBeChecked();
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(page.getByRole("button", { name: "Example" })).toBeVisible();
  await expect(input).not.toContainText('"name"');
});
