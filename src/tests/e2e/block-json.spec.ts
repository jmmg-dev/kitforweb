import { expect, test } from "@playwright/test";
import { converterOutput, loadExample, openTool, typeInEditor } from "./helpers";

test.describe("3.1 JSON", () => {
  test("JSON syntax errors are translated and marked in converter tools", async ({ page }) => {
    await openTool(page, "/es/json-a-csv");
    await typeInEditor(page, page.getByRole("textbox", { name: "input.json" }), '[{"id": 1,}]');
    const output = page.getByRole("region", { name: "output.csv" });
    await expect(output.getByRole("alert")).toContainText("Se esperaba un nombre de propiedad entre comillas dobles");
    await expect(output.getByRole("alert")).not.toContainText("Invalid JSON");
    await expect(page.locator(".cm-lintRange-error").first()).toBeVisible();
  });

  test("JSON Diff marks the side that does not parse", async ({ page }) => {
    await openTool(page, "/es/comparar-json");
    await loadExample(page);
    await typeInEditor(page, page.getByRole("textbox", { name: "Modificado" }), '{"a": 1,}');
    const alert = page.getByRole("region", { name: "Diferencias" }).getByRole("alert");
    await expect(alert).toContainText("El JSON Modificado no es válido.");
    await expect(alert).toContainText("Se esperaba un nombre de propiedad entre comillas dobles");
    await expect(page.locator(".cm-lintRange-error").first()).toBeVisible();
  });

  test("JSON → TypeScript generates interfaces in a worker", async ({ page }) => {
    await openTool(page, "/en/json-to-typescript");
    await loadExample(page);
    await expect(converterOutput(page)).toContainText("export interface User {", { timeout: 20_000 });
    await expect(converterOutput(page)).toContainText("email?:");
  });

  test("TypeScript → JSON generates a sample from interfaces, and the JSON side points there", async ({ page }) => {
    await openTool(page, "/es/json-a-typescript");
    // TypeScript pasted on the JSON side: a hint instead of a parse error.
    await typeInEditor(page, page.getByRole("textbox", { name: "input.json" }), "export interface User { id: number }");
    await expect(page.getByText("Esto parece TypeScript, no JSON.")).toBeVisible();

    await page.getByRole("button", { name: "Intercambiar" }).click();
    await loadExample(page);
    const out = converterOutput(page);
    await expect(out).toContainText('"email": "ada@example.com"');
    await expect(out).toContainText('"roles": [');
    await expect(out).toContainText('"city": "London"');
    // Optional fields can be left out.
    await page.getByRole("switch", { name: "Campos opcionales" }).click();
    await expect(out).not.toContainText('"email"');
  });

  // add-doc:off json-to-zod start
  // test("JSON → Zod generates a schema", async ({ page }) => {
  //   await openTool(page, "/es/json-a-zod");
  //   await loadExample(page);
  //   await expect(converterOutput(page)).toContainText("export const TaskSchema = z.object({", { timeout: 20_000 });
  // });
  // add-doc:off json-to-zod end

  test("JSON → Mock generates the requested number of records", async ({ page }) => {
    await openTool(page, "/en/json-mock-data-generator");
    await loadExample(page);
    await page.getByLabel("Records").fill("3");
    await expect(converterOutput(page)).toContainText('"firstName":');
    await expect(converterOutput(page)).toContainText('"id": 1');
  });

  test("JSON Diff lists changes by path", async ({ page }) => {
    await openTool(page, "/en/json-diff");
    await loadExample(page);
    const list = page.getByRole("list", { name: "Differences" });
    await expect(list).toContainText("user.address.city");
    await expect(list).toContainText('"London"');
    await expect(list).toContainText("features[2]");
    await expect(page.getByText("2 added")).toBeVisible();
    await expect(page.getByText("1 removed")).toBeVisible();
  });

  test("JSON ↔ YAML converts both ways", async ({ page }) => {
    await openTool(page, "/en/json-to-yaml");
    await loadExample(page);
    await expect(converterOutput(page)).toContainText("runs-on: ubuntu-latest");
    await page.getByRole("button", { name: "Swap" }).click();
    await expect(page.getByRole("toolbar").getByText("YAML → JSON")).toBeVisible();
    await expect(converterOutput(page)).toContainText('"runs-on": "ubuntu-latest"');
  });

  test("JSON ↔ CSV flattens nested objects", async ({ page }) => {
    await openTool(page, "/es/json-a-csv");
    await loadExample(page);
    await expect(converterOutput(page)).toContainText("id,name,email,address.city,address.country,active");
    await page.getByRole("button", { name: "Intercambiar" }).click();
    await expect(converterOutput(page)).toContainText('"city": "London"');
  });
});
