import { expect, test } from "@playwright/test";
import { converterOutput, loadExample, openTool, typeInEditor } from "./helpers";

test.describe("3.7 Back: SQL and APIs", () => {
  test("SQL formatter puts each clause on its own line", async ({ page }) => {
    await openTool(page, "/en/sql-formatter");
    await loadExample(page);
    await expect(converterOutput(page)).toContainText("SELECT");
    await expect(converterOutput(page)).toContainText("LEFT JOIN orders o ON o.user_id = u.id");
    await expect(converterOutput(page)).toContainText("HAVING");
    // Formatted SQL is still SQL: Swap puts it back in the input.
    await page.getByRole("button", { name: "Swap" }).click();
    await expect(page.getByRole("textbox", { name: "query.sql" })).toContainText("LEFT JOIN orders o");
  });

  test("SQL → ER diagram draws tables and relations", async ({ page }) => {
    await openTool(page, "/es/sql-a-diagrama-er");
    await loadExample(page);
    await expect(page.getByTestId("er-summary")).toContainText("4 tablas");
    await expect(page.getByTestId("er-diagram").locator("svg")).toBeVisible({ timeout: 15_000 });
  });

  test("SQL → ER diagram opens in the Mermaid editor through the link", async ({ page }) => {
    await openTool(page, "/en/sql-to-er-diagram");
    await loadExample(page);
    await page.getByRole("link", { name: "Open in Mermaid" }).click();
    await expect(page).toHaveURL(/\/en\/mermaid-editor/);
    await expect(page.getByRole("region", { name: "diagram.mmd" }).locator(".cm-content").first()).toContainText(
      "erDiagram",
    );
    await expect(page.getByTestId("mermaid-preview").locator("svg")).toContainText("order_items", { timeout: 15_000 });
  });

  // add-doc:off openapi-viewer start
  // test("OpenAPI viewer lists the operations", async ({ page }) => {
  //   await openTool(page, "/en/openapi-viewer");
  //   await loadExample(page);
  //   await expect(page.getByTestId("api-title")).toContainText("Bookstore API");
  //   await expect(page.getByTestId("api-operation")).toHaveCount(3);
  //   await expect(page.getByTestId("api-operation").first()).toContainText("/books");
  // });
  // add-doc:off openapi-viewer end

  test("JSON Schema validator reports each failing field", async ({ page }) => {
    await openTool(page, "/en/json-schema-validator");
    await loadExample(page);
    const errors = page.getByTestId("schema-errors");
    await expect(errors).toContainText("emailLn 3");
    await expect(errors).toContainText("must be a valid email");
    await expect(errors).toContainText("must be one of");
    await expect(errors).toContainText("unexpected property “trial”");
  });

  test("JSON Schema validator marks a JSON syntax error in the data editor, in the user's language", async ({
    page,
  }) => {
    await openTool(page, "/es/validar-json-schema");
    await loadExample(page);
    // Schema errors come from Ajv in English: they are shown in the user's language.
    const errors = page.getByTestId("schema-errors");
    await expect(errors).toContainText("debe ser un email válido");
    await expect(errors).toContainText('debe ser uno de: "free", "pro", "team"');
    await expect(errors).toContainText("debe ser mayor o igual que 1");
    await expect(errors).toContainText("propiedad no permitida «trial»");
    await expect(errors).not.toContainText("must be");
    // A trailing comma in the data: the editor marks it and the message is translated.
    const data = page.getByRole("textbox", { name: "Datos" });
    await typeInEditor(page, data, '{\n  "id": 42,\n  "seats": 0,\n}');
    const result = page.getByRole("region", { name: "Validación" }).getByRole("alert");
    await expect(result).toContainText("Se esperaba un nombre de propiedad entre comillas dobles");
    await expect(result).not.toContainText("PropertyNameExpected");
    await expect(page.locator(".cm-lintRange-error").first()).toBeVisible();
  });

  test("JSON Schema validator exports the schema to Zod and OpenAPI", async ({ page }) => {
    await openTool(page, "/es/validar-json-schema");
    // Nothing to copy yet: no copy button.
    await expect(page.getByRole("button", { name: /^Copiar/ })).toHaveCount(0);
    await loadExample(page);
    // One copy button per code block, plus the result (the errors of the example data).
    await expect(page.getByRole("button", { name: "Copiar schema.json" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copiar data.json" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copiar Validación" })).toBeVisible();
    await page.getByRole("radio", { name: "Zod" }).click();
    await expect(page.getByRole("button", { name: "Copiar schema.ts" })).toBeVisible();
    const zod = page.getByRole("region", { name: "schema.ts" });
    await expect(zod).toContainText("export const RootSchema = z.strictObject({");
    await expect(zod).toContainText("email: z.email(),");
    await expect(zod).toContainText('plan: z.enum(["free", "pro", "team"]),');

    await page.getByRole("radio", { name: "OpenAPI" }).click();
    const openapi = page.getByRole("region", { name: "openapi.yaml" });
    await expect(openapi).toContainText("openapi: 3.1.0");
    await page.getByRole("radio", { name: "3.0" }).click();
    await expect(openapi).toContainText("openapi: 3.0.3");

    // Back to the validation of the data.
    await page.getByRole("radio", { name: "Validación" }).click();
    await expect(page.getByTestId("schema-errors")).toContainText("debe ser un email válido");
  });

  test("XML → JSON keeps attributes", async ({ page }) => {
    await openTool(page, "/en/xml-to-json");
    await loadExample(page);
    await expect(converterOutput(page)).toContainText('"@_number": "INV-2026-042"');
    await expect(converterOutput(page)).toContainText('"name": "Ada Lovelace"');
  });

  test("XML formatter indents a SOAP envelope", async ({ page }) => {
    await openTool(page, "/es/formatear-xml");
    await loadExample(page);
    await expect(converterOutput(page)).toContainText("<soap:Envelope");
    await expect(converterOutput(page)).toContainText("<OrderId>1042</OrderId>");
    await expect(converterOutput(page)).toContainText("<![CDATA[Ship <fast> & safe]]>");
  });

  test("XML syntax errors are translated and marked in the input", async ({ page }) => {
    await openTool(page, "/es/formatear-xml");
    await typeInEditor(page, page.getByRole("textbox", { name: "input.xml" }), "<root>\n<name>Ada</Name>\n</root>");
    const alert = page.getByRole("region", { name: "output.xml" }).getByRole("alert");
    await expect(alert).toContainText("Se esperaba el cierre de «name»");
    await expect(alert).toContainText("Las etiquetas distinguen mayúsculas y minúsculas.");
    await expect(alert).not.toContainText("Expected closing tag");
    await expect(page.locator(".cm-lintRange-error").first()).toBeVisible();
  });
});
