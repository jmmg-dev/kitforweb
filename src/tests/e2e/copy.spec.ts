import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { openTool } from "./helpers";

/** Published tools and their English URL, from the release plan (`- [x] \`id\` Name (/en/slug)`). */
const published = [
  ...readFileSync(join(process.cwd(), "docs/tools.md"), "utf8").matchAll(
    /^- \[x\] `([a-z0-9-]+)` .*\((\/en\/[a-z0-9-]+)\)$/gm,
  ),
].map(([, id, path]) => ({ id, path }));

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** Clicks every visible copy button (main and per row) and checks each one copies something. */
async function expectCopyButtonsWork(page: Page, when: string) {
  const buttons = page.getByRole("button", { name: /^Copy/ });
  const count = await buttons.count();
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    if (!(await button.isVisible()) || (await button.isDisabled())) continue;
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await button.click();
    const label = (await button.getAttribute("aria-label")) ?? (await button.innerText());
    expect((await clipboard(page)).trim(), `${when}: "${label}" (#${i}) copied nothing`).not.toBe("");
  }
}

test.describe("Copy buttons copy something, and are hidden when there is nothing to copy", () => {
  test("the release plan lists the published tools", () => {
    expect(published.length).toBeGreaterThan(30);
  });

  for (const { id, path } of published) {
    test(id, async ({ page }) => {
      await openTool(page, path);
      await expectCopyButtonsWork(page, "initial state");

      const example = page.getByRole("button", { name: "Example", exact: true });
      if (await example.isVisible()) {
        await example.click();
        await page.waitForTimeout(600); // debounced results
        await expectCopyButtonsWork(page, "with the example");
      }

      const clear = page.getByRole("button", { name: "Clear", exact: true });
      if (await clear.isVisible()) {
        await clear.click();
        await page.waitForTimeout(600);
        await expectCopyButtonsWork(page, "after clearing");
      }
    });
  }
});
