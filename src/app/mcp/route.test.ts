import { afterEach, describe, expect, it, vi } from "vitest";
import { site } from "@/config/site";
import { GET, OPTIONS, POST } from "./route";

const ENDPOINT = "http://localhost:3000/mcp";
const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new Request(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
      body,
    }),
  );
const get = (headers: Record<string, string> = {}) => GET(new Request(ENDPOINT, { headers }));
const hashCall = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "hash", arguments: {} },
});

afterEach(() => vi.unstubAllEnvs());

describe("/mcp", () => {
  it("answers a call without a session, open to other origins", async () => {
    const res = await post(hashCall);
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect((await res.json()).result.content[0].text).toContain(`(${site.url}/`);
  });

  it("links to the local site in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { result } = await (await post(hashCall)).json();
    expect(result.content[0].text).toContain("(http://localhost:3000/");
  });

  it("refuses a body over the limit, declared or not", async () => {
    expect((await post("x".repeat(103_000))).status).toBe(413);
    expect((await post("{}", { "content-length": "999999" })).status).toBe(413);
  });

  it("answers the CORS preflight", () => {
    expect(OPTIONS().status).toBe(204);
  });

  it("sends a browser to the page in its language, and refuses any other GET", () => {
    const page = get({ accept: "text/html", "accept-language": "fr-FR" });
    expect([page.status, page.headers.get("location")]).toEqual([302, "/fr/mcp"]);
    expect(get({ accept: "text/html", cookie: "a=b; NEXT_LOCALE=pt" }).headers.get("location")).toBe("/pt/mcp");
    expect(get({ accept: "text/event-stream" }).status).toBe(405);
    expect(get().status).toBe(405);
  });
});
