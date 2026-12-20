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

test("mobile: the actions are icons with a name, large enough for a finger", async ({ page }) => {
  await page.goto("/en/json-formatter");
  const toolbar = page.getByRole("toolbar", { name: "Actions" });
  for (const name of ["Example", "Clear"]) {
    const box = await toolbar.getByRole("button", { name, exact: true }).boundingBox();
    expect(box!.height, name).toBeGreaterThanOrEqual(40);
    expect(box!.width, name).toBeGreaterThanOrEqual(40);
    // Only the icon: with its text it would be wider.
    expect(box!.width, name).toBeLessThan(56);
  }
});

test("mobile: the options in the output panel change the result", async ({ page }) => {
  await page.goto("/en/json-formatter");
  await page.getByRole("button", { name: "Example", exact: true }).click();
  await page.getByRole("region", { name: "output.json" }).getByRole("radio", { name: "Minify" }).click();
  await expect(page.getByRole("region", { name: "output.min.json" }).locator(".cm-content").first()).toContainText(
    '{"name":"kitforweb","version":"1.0.0"',
  );
});

test("mobile: pinching the Mermaid diagram with two fingers zooms it in and out", async ({ page }) => {
  await page.goto("/en/mermaid-editor");
  const preview = page.getByTestId("mermaid-preview");
  await expect(preview.locator("svg")).toBeVisible({ timeout: 15_000 });
  await preview.scrollIntoViewIfNeeded();
  const zoom = page.getByRole("button", { name: /^Reset zoom/ });
  const percent = async () => parseInt((await zoom.textContent())!, 10);
  expect(await percent()).toBe(100);

  // Playwright has no multi-touch API: the fingers go through the DevTools protocol.
  const box = (await preview.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const pinch = async (from: number, to: number) => {
    const fingers = (gap: number) => [
      { x: x - gap, y, id: 0 },
      { x: x + gap, y, id: 1 },
    ];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(from) });
    for (let step = 1; step <= 5; step++) {
      const gap = from + ((to - from) * step) / 5;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(gap) });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await pinch(30, 60);
  await expect.poll(percent).toBeGreaterThan(150);
  const zoomed = await percent();
  await pinch(80, 30);
  await expect.poll(percent).toBeLessThan(zoomed);
});
