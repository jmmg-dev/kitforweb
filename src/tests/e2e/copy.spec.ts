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

test("JSON Diff copies each side and the differences, but not an 'identical' status", async ({ page }) => {
  await openTool(page, "/en/json-diff");
  await page.getByRole("button", { name: "Example", exact: true }).click();
  await page.getByRole("button", { name: "Copy original.json" }).click();
  expect(await clipboard(page)).toContain('"zip": "W1"');
  await page.getByRole("button", { name: "Copy modified.json" }).click();
  expect(await clipboard(page)).toContain('"license": "MIT"');
  await page.getByRole("button", { name: "Copy Differences" }).click();
  expect(await clipboard(page)).toContain('"path": "user.address.city"');

  // Same document on both sides: the result is only a status, so no copy button.
  await page.getByRole("button", { name: "Copy original.json" }).click();
  const modified = page.getByRole("textbox", { name: "Modified" });
  await modified.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(await clipboard(page));
  await expect(page.getByText("The two documents are equivalent.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy Differences" })).toHaveCount(0);
});

test("JSON Formatter copies the error report of invalid JSON", async ({ page }) => {
  await openTool(page, "/es/formatear-json");
  const input = page.getByRole("textbox", { name: "JSON de entrada" });
  await input.click();
  await page.keyboard.insertText('{\n  "a": 1,\n}');
  await page.getByRole("button", { name: "Copiar output.json" }).click();
  const report = await clipboard(page);
  expect(report).toContain("1 error encontrado");
  expect(report).toContain("Lín 3, Col 1");
  expect(report).toContain("Se esperaba un nombre de propiedad entre comillas dobles");
});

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
