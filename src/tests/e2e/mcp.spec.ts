import { expect, test, type APIRequestContext } from "@playwright/test";
import { converterOutput } from "./helpers";

/** Calls a tool of the MCP server and returns its answer, with the link as a path of this site. */
async function callTool(request: APIRequestContext, name: string, args: Record<string, unknown>) {
  const res = await request.post("/mcp", {
    headers: { accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
  });
  expect(res.status()).toBe(200);
  const text: string = (await res.json()).result.content[0].text;
  const url = new URL(/\]\((.+)\)$/.exec(text)![1]!);
  return { text, path: url.pathname + url.hash };
}

test("the link of a conversion opens the tool with the content, in the same direction", async ({ page, request }) => {
  const { text, path } = await callTool(request, "json_yaml", { to: "json", input: "name: Ada", lang: "es" });
  expect(text).toContain('"name": "Ada"');
  expect(path).toMatch(/^\/es\//);
  await page.goto(path);
  await expect(converterOutput(page)).toContainText('"name": "Ada"');

  // Working on the tool drops the fragment, so a reload keeps the user's content.
  await page.getByTestId("tool-workspace").locator(".cm-content").first().click();
  await expect(page).not.toHaveURL(/#data=/);
});

test("a damaged link warns and opens the tool anyway", async ({ page, request }) => {
  const { path } = await callTool(request, "json_format", { json: '{"a":1}' });
  await page.goto(path.slice(0, -5));
  await expect(page.getByTestId("tool-workspace").getByRole("alert")).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Actions" })).toBeVisible();
});

test("Mermaid is validated on the server of the production build", async ({ request }) => {
  const good = await callTool(request, "mermaid", { code: "sequenceDiagram\n A->>B: hi" });
  expect(good.text).toContain("\nValid.\n");
  const bad = await callTool(request, "mermaid", { code: "flowchart TD\n A[Start --> B" });
  expect(bad.text).toContain("\nNot valid.\n");
});

test("/mcp sends a browser to its page and refuses other GET requests", async ({ page, request }) => {
  await page.goto("/mcp");
  await expect(page).toHaveURL(/\/en\/mcp$/);
  await expect(page.getByText("claude mcp add --transport http")).toBeVisible();
  expect((await request.get("/mcp", { headers: { accept: "application/json" } })).status()).toBe(405);
});

test("the home presents the MCP server above the tools", async ({ page }) => {
  await page.goto("/en");
  const panel = page.locator('section[aria-labelledby="mcp-panel-title"]');
  const list = page.locator('section[aria-labelledby="all-tools"]');
  expect((await panel.boundingBox())!.y).toBeLessThan((await list.boundingBox())!.y);
  await panel.getByRole("link").click();
  await expect(page).toHaveURL(/\/en\/mcp$/);
});

test("the explorer ends with the MCP server, Settings and Support, in that order", async ({ page }) => {
  await page.goto("/en/json-formatter");
  const extras = page.getByRole("complementary").locator("[data-explorer-extras]");
  await expect(extras.locator("li")).toHaveText([/MCP/, /Settings/, /Support/]);
});
