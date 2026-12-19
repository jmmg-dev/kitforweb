import { describe, expect, it } from "vitest";
import { bytesToBase64 } from "@/lib/utils/encoding/base64";
import { compressBytes } from "@/lib/utils/encoding/gzip";
import { decodeToolLink, encodeToolLink, isToolLinkHash } from "./tool-link";

describe("tool links", () => {
  it("carry any text and option, with or without #", async () => {
    const data = { main: 'ñ 日本 👩‍💻\n"x"', direction: "1", options: { a: true } };
    const hash = await encodeToolLink(data);
    expect(hash).toMatch(/^data=[\w-]+$/);
    expect(isToolLinkHash(`#${hash}`)).toBe(true);
    expect(await decodeToolLink(hash)).toEqual(data);
    expect(await decodeToolLink(`#${hash}`)).toEqual(data);
  });

  it("detect a cut or altered link", async () => {
    const hash = await encodeToolLink({ main: "some content long enough to be cut" });
    expect(await decodeToolLink(hash.slice(0, -4))).toBeNull();
    expect(await decodeToolLink(`${hash.slice(0, 20)}AAAA${hash.slice(24)}`)).toBeNull();
    expect(await decodeToolLink("data=***")).toBeNull();
  });

  it("only accept an object", async () => {
    const list = bytesToBase64(await compressBytes(new TextEncoder().encode("[1]"), "deflate"), true);
    expect(await decodeToolLink(`data=${list}`)).toBeNull();
    expect(await decodeToolLink("#about")).toBeNull();
  });
});
