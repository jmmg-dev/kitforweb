import { expect, test } from "@playwright/test";
import { loadExample, openTool } from "./helpers";

test.describe("3.3 Security", () => {
  test("Hash computes every digest and verifies a checksum", async ({ page }) => {
    await openTool(page, "/en/hash-generator");
    await loadExample(page);
    await expect(page.getByTestId("digest-MD5")).toHaveText("9e107d9d372bb6826bd81d3542a419d6");
    await expect(page.getByTestId("digest-SHA-256")).toHaveText(
      "d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592",
    );
    // Hex and Base64 side by side, so a checksum in either format can be compared by eye.
    await expect(page.getByTestId("digest-SHA-256-base64")).toHaveText("16j7swfXgJRpypq8sAguT41WUeRtPNt2LQLQvzfJ5ZI=");
    await expect(page.getByTestId("digest-SHA-384-sri")).toHaveText(/^sha384-/);
    await page
      .getByLabel("Expected hash (optional)")
      .fill("D7A8FBB307D7809469CA9ABCB0082E4F8D5651E46D3CDB762D02D0BF37C9E592");
    await expect(page.getByText("Matches the SHA-256 hash")).toBeVisible();
    // The matching hash is highlighted.
    await expect(page.locator('li[aria-current="true"]')).toContainText("SHA-256");
    await page.getByRole("button", { name: "Copy SHA-256 Base64" }).click();
  });

  // add-doc:off hmac start
  // test("HMAC signs a webhook body and checks the received signature", async ({ page }) => {
  //   await openTool(page, "/en/hmac-generator");
  //   await loadExample(page);
  //   const hex = "ca5a82e97850f2e4aaee54a1ff855afba6539309d597b6e94e8784ba789bb07a";
  //   await expect(page.getByTestId("hmac-hex")).toHaveText(hex);
  //   await page.getByLabel("Signature received (optional)").fill(`sha256=${hex}`);
  //   await expect(page.getByText("Signature matches")).toBeVisible();
  // });
  // add-doc:off hmac end

  test("sensitive tools explain that nothing is saved", async ({ page }) => {
    await openTool(page, "/es/generador-hash");
    const badge = page.getByText("Sensible: no se guarda en el navegador");
    await badge.focus();
    await expect(page.getByRole("tooltip")).toContainText("El contenido solo existe en la memoria de esta pestaña");
  });

  test("UUID generates in bulk and inspects a v7", async ({ page }) => {
    await openTool(page, "/es/generador-uuid");
    await loadExample(page);
    await expect(page.getByTestId("uuid-info")).toContainText("Versión 7");
    await expect(page.getByTestId("uuid-info")).toContainText("2024");
    const items = page.getByTestId("uuid-list").locator("li");
    await expect(items).toHaveCount(5);
    await expect(items.first()).toHaveText(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  test("Bcrypt hashes and verifies a password", async ({ page }) => {
    await openTool(page, "/en/bcrypt-generator");
    await loadExample(page);
    await expect(page.getByText("The password matches the hash")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("bcrypt-hash")).toHaveText(/^\$2b\$10\$[./A-Za-z0-9]{53}$/, { timeout: 20_000 });
  });

  test("Password generator honours the length and builds a .env line", async ({ page }) => {
    await openTool(page, "/en/password-generator");
    await loadExample(page);
    await expect(page.getByTestId("pw-length")).toHaveText("24");
    const first = page.getByTestId("password-list").locator("li span").first();
    await expect(first).toHaveText(/^.{24}$/);
    await expect(page.getByTestId("env-line")).toHaveCount(0);

    // The .env secret is its own mode, with its options on the left and the result on the right.
    await page.getByRole("radio", { name: "Secret for .env" }).click();
    await expect(page.getByTestId("password-list")).toHaveCount(0);
    await expect(page.getByTestId("env-line")).toHaveText(/^SECRET_KEY=[0-9a-f]{64}$/);
    await expect(page.getByText("256 bits of entropy")).toBeVisible();
    await page.getByLabel("Variable name").fill("JWT_SECRET");
    await expect(page.getByTestId("env-line")).toHaveText(/^JWT_SECRET=[0-9a-f]{64}$/);
  });

  // add-doc:off keypair start
  // test("Keys converts PEM to JWK and generates new pairs", async ({ page }) => {
  //   await openTool(page, "/en/rsa-ec-key-generator");
  //   await loadExample(page);
  //   await expect(page.getByTestId("converted-key")).toContainText('"crv": "P-256"');
  //   await page.getByRole("radio", { name: "Generate" }).click();
  //   await page.getByRole("button", { name: "Generate key pair" }).click();
  //   await expect(page.getByTestId("public-pem")).toContainText("-----BEGIN PUBLIC KEY-----");
  // });
  // add-doc:off keypair end

  // add-doc:off x509 start
  // test("X.509 decodes subject, SAN and validity", async ({ page }) => {
  //   await openTool(page, "/en/x509-certificate-decoder");
  //   await loadExample(page);
  //   await expect(page.getByRole("heading", { name: "kitforweb.example" })).toBeVisible();
  //   await expect(page.getByText("www.kitforweb.example")).toBeVisible();
  //   await expect(page.getByText(/Valid · \d+ days left/)).toBeVisible();
  // });
  // add-doc:off x509 end
});
