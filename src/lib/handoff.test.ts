import { describe, expect, it } from "vitest";
import { handoff } from "./handoff";
import { detectTools } from "./detect-tools";

describe("handoff", () => {
  it("keeps pasted content until the tool clears it", () => {
    handoff.put("base64", "aGk=");
    expect(handoff.peek("base64")).toBe("aGk=");
    handoff.clear("base64");
    expect(handoff.peek("base64")).toBeUndefined();
  });
});

describe("detectTools", () => {
  it("maps detected data to released tools", () => {
    const r = detectTools('{"a": 1}');
    expect(JSON.stringify(r)).toContain("json-format");
  });
});
