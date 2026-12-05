import { describe, expect, it } from "vitest";
import nodeStub, {
  createReadStream,
  dirname,
  existsSync,
  isAbsolute,
  join,
  lstatSync,
  readlinkSync,
} from "./empty-module";

describe("browser stand-in for fs and path", () => {
  it("answers the path helpers and refuses file access", () => {
    expect(existsSync()).toBe(false);
    expect(dirname("/a/b/c.json")).toBe("/a/b");
    expect(isAbsolute("/a")).toBe(true);
    expect(isAbsolute("a")).toBe(false);
    expect(join("a", "b")).toBe("a/b");
    for (const fn of [createReadStream, lstatSync, readlinkSync])
      expect(() => fn()).toThrow("Not available in the browser");
    expect(nodeStub.join).toBe(join);
  });
});
