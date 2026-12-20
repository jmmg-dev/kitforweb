import { describe, expect, it } from "vitest";
import { toolLoaders } from "./tool-loaders";
import { groupedTools, toolForKind, tools } from "./tools";

describe("tool registry", () => {
  it("loads a component for every released tool", async () => {
    for (const tool of tools) {
      const mod = await toolLoaders[tool.id]();
      expect(typeof mod.default, tool.id).toBe("function");
    }
  }, 60_000);

  it("groups the released tools and maps data kinds to them", () => {
    expect(groupedTools().flatMap((g) => g.tools)).toHaveLength(tools.length);
    expect(toolForKind("jwt")).toBe("jwt-decoder");
  });
});
