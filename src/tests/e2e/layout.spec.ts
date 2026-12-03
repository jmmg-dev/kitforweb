import { expect, test } from "@playwright/test";

/** The SEO content lives in a dialog, so on desktop the tool takes all the height left under its header. */
test("on desktop the tool fills the content panel without scrolling it", async ({ page }) => {
  const paths = [
    "/en/json-formatter",
    "/en/url-parser",
    // add-doc:off gradient start
    // "/es/generador-gradientes-css",
    // add-doc:off gradient end
  ];
  for (const path of paths) {
    await page.goto(path);
    const toolbar = page.getByRole("toolbar", { name: /^(Actions|Acciones)$/ });
    await expect(toolbar).toBeVisible({ timeout: 15_000 });
    const main = await page.locator("main").evaluate((m) => ({ scroll: m.scrollHeight, client: m.clientHeight }));
    expect(main.scroll, path).toBeLessThanOrEqual(main.client);
    // ...and actually uses that height: the workspace ends near the bottom of the panel.
    const gap = await page.evaluate(() => {
      const main = document.querySelector("main")!.getBoundingClientRect();
      const ws = document.querySelector('[data-testid="tool-workspace"]')!.getBoundingClientRect();
      return main.bottom - ws.bottom;
    });
    expect(gap, path).toBeLessThan(24);
  }
});

/** On a wide screen, collapsing the sidebar gives its width to the tool instead of leaving it as margins. */
test("collapsing the sidebar widens the tool on large screens", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/en/json-formatter");
  const workspace = page.getByTestId("tool-workspace");
  await expect(workspace).toBeVisible({ timeout: 15_000 });
  const width = async () => (await workspace.boundingBox())!.width;
  const open = await width();
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect.poll(width).toBeGreaterThan(open + 200);
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect.poll(width).toBe(open);
});

/**
 * The IDE frame is one viewport tall and only its panels scroll. Nothing may
 * stretch the document (e.g. an absolute `sr-only` label placed against the
 * root), or the whole page scrolls and the tab bar leaves the screen.
 */
test("no page scrolls the document, even with its example loaded", async ({ page, request }) => {
  test.setTimeout(300_000);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const paths = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+(\/en(?:\/[^<]*)?)<\/loc>/g)].map(([, p]) => p);
  // Home, about and at least one tool: how many tools depends on docs/tools.md.
  expect(paths.length).toBeGreaterThan(2);

  // Records the tallest the document gets on every frame: some overflow is transient (e.g. while rendering).
  await page.addInitScript(() => {
    const w = window as typeof window & { maxScrollHeight?: number };
    w.maxScrollHeight = 0;
    const sample = () => {
      if (document.scrollingElement) {
        w.maxScrollHeight = Math.max(w.maxScrollHeight!, document.scrollingElement.scrollHeight);
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

  const overflowing: string[] = [];
  for (const path of paths) {
    await page.goto(path);
    const isTool = path !== "/en" && path !== "/en/about";
    if (isTool) {
      // The tool is a client component: wait until it mounts before loading its example.
      await expect(page.getByRole("toolbar", { name: "Actions" })).toBeVisible({ timeout: 15_000 });
      const example = page.getByRole("button", { name: "Example", exact: true });
      if ((await example.count()) > 0) await example.first().click();
    }
    await page.waitForTimeout(1_000);
    const { maxScrollHeight, innerHeight } = await page.evaluate(() => ({
      maxScrollHeight: (window as typeof window & { maxScrollHeight: number }).maxScrollHeight,
      innerHeight: window.innerHeight,
    }));
    if (maxScrollHeight > innerHeight) overflowing.push(`${path} (${maxScrollHeight}px > ${innerHeight}px)`);
    // On desktop only the tool's panels scroll, not the content panel around them (no double scrollbar).
    if (isTool) {
      const main = await page.locator("main").evaluate((m) => ({ scroll: m.scrollHeight, client: m.clientHeight }));
      if (main.scroll > main.client) overflowing.push(`${path} <main> (${main.scroll}px > ${main.client}px)`);
    }
  }
  expect(overflowing).toEqual([]);
});
