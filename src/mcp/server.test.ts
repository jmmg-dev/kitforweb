import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { site } from "@/config/site";
import { tools, type ToolId } from "@/config/tools";
import { toolPath } from "@/lib/routes";
import { decodeToolLink } from "@/lib/utils/share/tool-link";
import { mcpToolName } from "./clients";
import { createMcpServer } from "./server";
import { mcpTools } from "./tools";

async function connect(origin?: string) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([createMcpServer(origin).connect(serverSide), client.connect(clientSide)]);
  return client;
}

async function call(id: ToolId, args: Record<string, unknown>, origin?: string) {
  const result = await (await connect(origin)).callTool({ name: mcpToolName(id), arguments: args });
  const text = (result.content as { text: string }[])[0]!.text;
  return { text, isError: result.isError, url: /\]\((.+)\)$/.exec(text)?.[1] ?? "" };
}

afterEach(() => vi.restoreAllMocks());

describe("MCP server", () => {
  it("offers the published tools, and only those", async () => {
    const { tools: offered } = await (await connect()).listTools();
    expect(offered.map((t) => t.name)).toEqual(tools.map((t) => mcpToolName(t.id)));
    expect(offered.every((t) => t.description && t.title && t.annotations?.readOnlyHint)).toBe(true);
  });

  it("answers with the result and a link that carries the content", async () => {
    const { text, url } = await call("json-format", { json: '{"a":1}', lang: "es" });
    expect(text).toContain(`\`❯▮ ${site.name} · json_format\`\nVálido.\n`);
    expect(text).toContain('```json\n{\n  "a": 1\n}\n```');
    expect(text).toContain("[Abrir en ");
    const [page, hash] = url.split("#");
    expect(page).toBe(`${site.url}${toolPath("json-format", "es")}`);
    expect(await decodeToolLink(hash!)).toMatchObject({ main: '{"a":1}', mode: "format" });
  });

  it("links to the origin it is given", async () => {
    const { url } = await call("jwt-decoder", {}, "http://localhost:3000");
    expect(url).toBe(`http://localhost:3000${toolPath("jwt-decoder", "en")}`);
  });

  it("writes syntax errors in the user's language, with their position", async () => {
    const es = await call("json-format", { json: '{"a":1,}', lang: "es" });
    const en = await call("json-format", { json: '{"a":1,}' });
    expect(es.text).toContain("No es válido.");
    expect(en.text).toContain("Not valid.");
    expect(es.text).toMatch(/línea 1/);
    expect(en.text).toMatch(/line 1/);
  });

  it("keeps the original message of an error without a translation", async () => {
    const { text } = await call("json-yaml", { to: "json", input: "a: [1", lang: "es" });
    expect(text).toContain("No es válido.");
    expect(text).toMatch(/flow/i);
  });

  it("opens the empty tool when the content does not fit in a link", async () => {
    const noise = Array.from({ length: 9000 }, (_, i) => ((i * 7919) % 99_991).toString(36)).join(" ");
    const { text, url } = await call("text-diff", { left: noise, right: `${noise}x` });
    expect(text).toContain("too long for a link");
    expect(url).toBe(`${site.url}${toolPath("text-diff", "en")}`);
  });

  it("uses a fence longer than the backticks of the content", async () => {
    const { text } = await call("markdown", { markdown: "# A\n\n````js\nx\n````", table_of_contents: true });
    expect(text).toContain("`````markdown\n");
  });

  it("stops a regular expression with catastrophic backtracking", async () => {
    const { text, isError } = await call("regex-tester", { pattern: "^(a+)+$", tests: `${"a".repeat(40)}!` });
    expect(isError).toBe(true);
    expect(text).toContain("catastrophic backtracking");
  }, 10_000);

  it.each([new Error("boom"), "boom"])("reports an unexpected failure with the page of the tool", async (error) => {
    vi.spyOn(mcpTools.hash, "run").mockImplementation(() => {
      throw error;
    });
    const { text, isError, url } = await call("hash", {});
    expect(isError).toBe(true);
    expect(text).toContain("could not be processed: boom");
    expect(url).toContain(toolPath("hash", "en"));
  });

  it("rejects arguments that do not fit the schema", async () => {
    expect((await call("uuid", { count: 1000 })).isError).toBe(true);
  });
});
