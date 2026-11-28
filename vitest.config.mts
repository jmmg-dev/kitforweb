import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

/**
 * Test files whose tests are all commented out because their tools are not
 * released yet (docs/tools.md, add-doc skill). Vitest fails on a file with no
 * tests, so they are skipped until a tool of theirs is enabled again.
 */
function filesWithoutActiveTests(): string[] {
  const files = readdirSync(join(root, "src"), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".test.ts"))
    .map((f) => join(root, "src", f));
  return files
    .filter((file) => {
      const code = readFileSync(file, "utf8").replace(/^\s*\/\/.*$/gm, "");
      return !/\b(describe|it|test)(\.each\([^)]*\))?\(/.test(code);
    })
    .map((file) => relative(root, file).split(sep).join("/"));
}

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // Date tests must not depend on the machine time zone.
    env: { TZ: "UTC" },
    include: ["src/**/*.test.ts"],
    exclude: ["src/tests/e2e/**", "node_modules/**", ...filesWithoutActiveTests()],
  },
});
