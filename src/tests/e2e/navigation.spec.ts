import { expect, test } from "@playwright/test";

const JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTczNTY4OTYwMCwiZXhwIjo0MTAyNDQ0ODAwfQ.S-HTpGBysyhDx_Vwg45FNhQKJERrf5C_y_yL-pkwk3I";

test("/ redirects by Accept-Language, and only there", async ({ request }) => {
  const es = await request.get("/", { headers: { "accept-language": "es-ES,es;q=0.9,en;q=0.8" }, maxRedirects: 0 });
  expect(es.status()).toBe(307);
  expect(es.headers()["location"]).toMatch(/\/es$/);

  const fallback = await request.get("/", { headers: { "accept-language": "de-DE" }, maxRedirects: 0 });
  expect(fallback.headers()["location"]).toMatch(/\/en$/);

  const internal = await request.get("/fr/formater-json", { headers: { "accept-language": "es" }, maxRedirects: 0 });
  expect(internal.status()).toBe(200);
});

test("switches language to the equivalent page", async ({ page }) => {
  await page.goto("/en/json-formatter");
  await page
    .getByRole("contentinfo")
    .getByRole("button", { name: /^Language/ })
    .click();
  await page.getByRole("link", { name: /Español/ }).click();
  await expect(page).toHaveURL(/\/es\/formatear-json$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Formatear y validar JSON");
});

test("desktop has no activity bar: the explorer logo goes home", async ({ page }) => {
  await page.goto("/en/json-formatter");
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeHidden();
  const explorer = page.getByRole("complementary");
  await expect(explorer.getByRole("link", { name: "Home" })).toHaveCount(0);
  // Language and theme stay in the status bar, as on small screens.
  await expect(page.getByRole("contentinfo").getByRole("button", { name: /^Language/ })).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("button", { name: /^(Light|Dark)$/ })).toBeVisible();
  await explorer.getByRole("link", { name: "kitforweb" }).click();
  await expect(page).toHaveURL(/\/en$/);
});

test("the explorer collapses to a rail and filters by favorites", async ({ page }) => {
  await page.goto("/en/json-formatter");
  const explorer = page.getByRole("complementary");

  // Star next to the search: only favorites.
  await explorer.getByRole("button", { name: "Add JSON Formatter to favorites" }).click();
  await explorer.getByRole("button", { name: "Show only favorites" }).click();
  await expect(explorer.getByRole("link", { name: "JSON Formatter" })).toBeVisible();
  await expect(explorer.getByRole("link", { name: "JWT Decoder" })).toHaveCount(0);
  await explorer.getByRole("button", { name: "Show only favorites" }).click();
  await expect(explorer.getByRole("link", { name: "JWT Decoder" })).toBeVisible();

  // Collapsed: brand icon (home), expand, search, star, every tool as an icon, support and settings.
  await explorer.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(explorer).toBeHidden();
  const rail = page.getByRole("navigation", { name: "Explorer" });
  await expect(rail.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(rail.getByRole("link", { name: "About" })).toHaveCount(0);
  await expect(rail.getByRole("link", { name: "Support my projects" })).toBeVisible();
  await expect(rail.getByRole("link", { name: "JWT Decoder" })).toBeVisible();
  // The rail's star shows only the favorites, and it is remembered after reloading.
  await rail.getByRole("button", { name: "Show only favorites" }).click();
  await expect(rail.getByRole("link", { name: "JWT Decoder" })).toHaveCount(0);
  await page.reload();
  await expect(rail.getByRole("button", { name: "Show only favorites" })).toHaveAttribute("aria-pressed", "true");
  await expect(rail.getByRole("link", { name: "JSON Formatter" })).toBeVisible();
  await expect(rail.getByRole("link", { name: "JWT Decoder" })).toHaveCount(0);
  await rail.getByRole("button", { name: "Show only favorites" }).click();
  // The magnifier opens the search palette.
  await rail.getByRole("button", { name: "Search" }).click();
  await expect(page.getByPlaceholder("Search a tool or paste content…")).toBeVisible();
  await page.keyboard.press("Escape");
  await rail.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("dialog").getByRole("radiogroup", { name: "Theme" })).toBeVisible();
  await page.keyboard.press("Escape");
  await rail.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(explorer).toBeVisible();
  await expect(rail).toBeHidden();
});

test("explorer search filters tools", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("searchbox", { name: "Search tools…" }).fill("token");
  const explorer = page.getByRole("complementary");
  await expect(explorer.getByRole("link", { name: "JWT Decoder" })).toBeVisible();
  await expect(explorer.getByRole("link", { name: "Mermaid Editor" })).toHaveCount(0);
});

test("Ctrl+K opens the palette and jumps to a tool", async ({ page }) => {
  await page.goto("/en");
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search a tool or paste content…").fill("mermaid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/mermaid-editor$/);
  // The visited tool shows up as a tab.
  await expect(
    page.getByRole("navigation", { name: "Open tools" }).getByRole("link", { name: "Mermaid Editor" }),
  ).toBeVisible();
});

const detector = (page: import("@playwright/test").Page) =>
  page.getByRole("textbox", { name: /^Paste or drop content/ });

test("the smart detector opens the right tool with the content, not via the URL", async ({ page }) => {
  await page.goto("/en");
  await detector(page).fill(JWT);
  await expect(page.getByText("Looks like JWT:")).toBeVisible();
  await page.getByRole("button", { name: "JWT Decoder", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/jwt-decoder$/);
  expect(page.url()).not.toContain("eyJ");
  await expect(page.getByText('"name": "Ada Lovelace"')).toBeVisible();
});

test("content pasted on the home page without focusing anything reaches the smart detector", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/en");
  await expect(detector(page)).toBeVisible();
  await page.evaluate((text) => navigator.clipboard.writeText(text), JWT);
  await page.keyboard.press("ControlOrMeta+v");
  await expect(page.getByText("Looks like JWT:")).toBeVisible();
});

test("the smart detector counts down and opens YAML in the YAML → JSON direction", async ({ page }) => {
  await page.goto("/en");
  await detector(page).fill(["name: kitforweb", "features:", "  - json", "  - yaml", ""].join("\n"));
  await expect(page.getByText(/Opening JSON ↔ YAML in \d s…/)).toBeVisible();
  await expect(page).toHaveURL(/\/en\/json-to-yaml$/, { timeout: 6000 });
  await expect(page.getByTestId("tool-workspace").getByText("YAML → JSON", { exact: true })).toBeVisible();
  await expect(page.getByText('"name": "kitforweb"')).toBeVisible();
});

test("tool pages ship SEO content and metadata in the server HTML", async ({ request }) => {
  const html = await (await request.get("/es/formatear-json")).text();
  expect(html).toContain('<link rel="canonical" href="https://kitforweb.com/es/formatear-json"');
  expect(html).toContain('hrefLang="x-default" href="https://kitforweb.com/en/json-formatter"');
  expect(html).toContain('hrefLang="pt-BR" href="https://kitforweb.com/pt/formatar-json"');
  expect(html).toContain("Errores de JSON más comunes");
  expect(html).toContain('"@type":"FAQPage"');
  expect(html).toContain('"@type":"WebApplication"');
});

test("the SEO content opens in a dialog after the description", async ({ page }) => {
  await page.goto("/es/formatear-json");
  const dialog = page.getByRole("dialog", { name: "Formatear JSON" });
  // In the DOM (server-rendered) but closed until asked for.
  await expect(page.locator("dialog")).toContainText("Errores de JSON más comunes");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Sobre esta herramienta" }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Preguntas frecuentes" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Sobre esta herramienta" }).click();
  await dialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(dialog).toBeHidden();
});

test("sitemap, robots and llms.txt", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("https://kitforweb.com/fr/decodeur-jwt");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("User-Agent: ClaudeBot");
  expect(robots).toContain("Sitemap: https://kitforweb.com/sitemap.xml");
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("# kitforweb");
  expect(llms).toContain("[JSON Formatter](https://kitforweb.com/en/json-formatter)");
});

test("the old /about page redirects to the 'About the project' section of the home page", async ({ request, page }) => {
  const res = await request.get("/es/about", { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers()["location"]).toBe("/es#about");

  await page.goto("/es/about");
  await expect(page).toHaveURL(/\/es#about$/);
  const about = page.getByRole("region", { name: "Sobre el proyecto" });
  await expect(about).toBeInViewport();
  await expect(about.getByRole("img", { name: "Juan Manuel Muñoz González" })).toBeVisible();
  await expect(about.getByRole("link", { name: "GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/jmmg-dev/kitforweb",
  );
});

test("the explorer's Support link scrolls to the section from any tool", async ({ page }) => {
  await page.goto("/en/json-formatter");
  await page.getByRole("complementary").getByRole("link", { name: "Support", exact: true }).click();
  await expect(page).toHaveURL(/\/en#support$/);
  await expect(page.getByRole("region", { name: "Support my projects" })).toBeInViewport();
});
