#!/usr/bin/env node
/**
 * add-doc: publishes exactly the tools checked in docs/tools.md.
 *
 *   node .claude/skills/add-doc/scripts/add-doc.mjs status
 *   node .claude/skills/add-doc/scripts/add-doc.mjs apply
 *   node .claude/skills/add-doc/scripts/add-doc.mjs comment <file> <fromLine> <toLine> <id>
 *   node .claude/skills/add-doc/scripts/add-doc.mjs verify [--port 3310]
 *
 * Everything this script (or the skill) comments out is wrapped in
 *   // add-doc:off <id> start
 *   // ...original lines, each prefixed with "// "...
 *   // add-doc:off <id> end
 * so enabling the tool again just removes the markers and the prefixes.
 * Links in MDX content to a disabled tool become
 *   {/* add-doc:link <id> [label](/en/slug) *\/}label
 */
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const PLAN = join(ROOT, "docs/tools.md");
const REGISTRY = join(ROOT, "src/config/tools.ts");
const LOCALES = ["en", "es", "fr", "pt"];
const rel = (p) => relative(ROOT, p).split(sep).join("/");
const read = (p) => readFileSync(p, "utf8");
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------------------------------------------------------------- inputs

/** Every tool id, in registry order (the `toolIds` array is never commented). */
function allIds() {
  const src = read(REGISTRY);
  const block = src.slice(src.indexOf("export const toolIds = ["), src.indexOf("] as const;"));
  return [...block.matchAll(/^\s*"([a-z0-9-]+)",$/gm)].map((m) => m[1]);
}

/** Checked / unchecked tools in docs/tools.md, validated against the registry. */
function readPlan() {
  const ids = allIds();
  const wanted = new Map();
  const errors = [];
  for (const [n, line] of read(PLAN).split(/\r?\n/).entries()) {
    const m = line.match(/^- \[( |x|X)\] `([a-z0-9-]+)`/);
    if (!m) continue;
    const [, mark, id] = m;
    if (!ids.includes(id)) errors.push(`line ${n + 1}: unknown tool id "${id}"`);
    else if (wanted.has(id)) errors.push(`line ${n + 1}: "${id}" is listed twice`);
    else wanted.set(id, mark !== " ");
  }
  for (const id of ids) if (!wanted.has(id)) errors.push(`"${id}" is missing from docs/tools.md`);
  if (errors.length) fail(`docs/tools.md is not valid:\n  ${errors.join("\n  ")}`);
  return { ids, enabled: ids.filter((id) => wanted.get(id)), disabled: ids.filter((id) => !wanted.get(id)) };
}

/** Registry entry text of a tool (commented or not), without comment prefixes. */
function entryText(id) {
  const src = read(REGISTRY).replace(/^(\s*)\/\/ ?/gm, "$1");
  const start = src.indexOf(`    id: "${id}",`);
  if (start < 0) fail(`no registry entry for "${id}"`);
  return src.slice(start, src.indexOf("\n  },", start));
}

function slugsOf(id) {
  const text = entryText(id);
  return Object.fromEntries(LOCALES.map((l) => [l, text.match(new RegExp(`\\b${l}: "([^"]+)"`))[1]]));
}

/** Tools whose registry entry is currently active (not commented out). */
function activeIds() {
  return [...read(REGISTRY).matchAll(/^ {4}id: "([a-z0-9-]+)",$/gm)].map((m) => m[1]);
}

// ---------------------------------------------------------------- comment / uncomment

/**
 * "//" goes at the block's indentation and the code keeps its relative indent
 * after it ("  //   await x"): Prettier leaves that alone, and removing "// "
 * gives back the exact original line ("    await x").
 */
const commentLine = (line, indent) => {
  if (line.trim() === "") return `${indent}//`;
  const own = line.match(/^\s*/)[0].length;
  return `${indent}// ${line.slice(Math.min(own, indent.length))}`;
};
const uncommentLine = (line) => {
  const out = line.replace(/^(\s*)\/\/ ?/, "$1");
  return out.trim() === "" ? "" : out;
};

/** Wraps lines [from, to] (0-based, inclusive) in add-doc markers. */
function commentRange(lines, from, to, id) {
  const indent = lines[from].match(/^\s*/)[0];
  const body = lines.slice(from, to + 1).map((line) => commentLine(line, indent));
  lines.splice(
    from,
    to - from + 1,
    `${indent}// add-doc:off ${id} start`,
    ...body,
    `${indent}// add-doc:off ${id} end`,
  );
}

/** Removes every add-doc region of `id` in the text. Returns [text, count]. */
function uncommentRegions(text, id) {
  const lines = text.split("\n");
  const out = [];
  let inside = false;
  let count = 0;
  const start = new RegExp(`^\\s*// add-doc:off ${escape(id)} start\\s*$`);
  const end = new RegExp(`^\\s*// add-doc:off ${escape(id)} end\\s*$`);
  for (const line of lines) {
    if (start.test(line.replace(/\r$/, ""))) {
      inside = true;
      count++;
    } else if (end.test(line.replace(/\r$/, ""))) inside = false;
    else out.push(inside ? uncommentLine(line) : line);
  }
  return [out.join("\n"), count];
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

const sourceFiles = () => walk(join(ROOT, "src")).filter((f) => /\.(ts|tsx|mts|mjs|js)$/.test(f));

/**
 * Lucide icons in the registry import that no active entry uses are commented
 * (`// add-doc:icon Name,`) so lint stays clean; they come back when used again.
 */
function syncIconImports(src) {
  const start = src.indexOf("import {\n");
  const end = src.indexOf('} from "lucide-react";', start);
  if (start < 0 || end < 0) fail("cannot find the lucide-react import in the registry");
  const activeCode = src.replace(/^\s*\/\/.*$/gm, "");
  const block = src
    .slice(start, end)
    .split("\n")
    .map((line) => {
      const m = line.match(/^ {2}(?:\/\/ add-doc:icon )?([A-Z][A-Za-z0-9]*),$/);
      if (!m) return line;
      return new RegExp(`\\bicon: ${m[1]},`).test(activeCode) ? `  ${m[1]},` : `  // add-doc:icon ${m[1]},`;
    })
    .join("\n");
  return src.slice(0, start) + block + src.slice(end);
}

// ---------------------------------------------------------------- MDX links

function syncMdxLinks(enabled, disabled) {
  const slugToId = new Map();
  for (const id of [...enabled, ...disabled])
    for (const [l, s] of Object.entries(slugsOf(id))) slugToId.set(`/${l}/${s}`, id);
  const changes = [];
  for (const file of walk(join(ROOT, "src/content")).filter((f) => f.endsWith(".mdx"))) {
    let text = read(file);
    const before = text;
    // Restore links whose target is enabled again: `{/* add-doc:link id [label](url) */}label` -> `[label](url)`.
    text = text.replace(/\{\/\* add-doc:link ([a-z0-9-]+) (\[([^\]]+)\]\([^)]*\)) \*\/\}\3/g, (all, id, link) =>
      enabled.includes(id) ? link : all,
    );
    // Comment links to disabled tools (keep the label as plain text).
    text = text.replace(
      /(?<!\{\/\* add-doc:link [a-z0-9-]+ )\[([^\]]+)\]\((\/(?:en|es|fr|pt)\/[a-z0-9-]+)(#[^)]*)?\)/g,
      (all, label, path) => {
        const id = slugToId.get(path);
        return id && disabled.includes(id) ? `{/* add-doc:link ${id} ${all} */}${label}` : all;
      },
    );
    if (text !== before) {
      writeFileSync(file, text);
      changes.push(rel(file));
    }
  }
  return changes;
}

// ---------------------------------------------------------------- reference scan

/** Places outside the registry that still point to tools that are (or will be) disabled. */
function scanReferences(enabled, disabled) {
  const found = [];
  const inRegion = (lines, i) => {
    for (let k = i; k >= 0; k--) {
      if (/add-doc:off [a-z0-9-]+ end/.test(lines[k]) && k !== i) return false;
      if (/add-doc:off [a-z0-9-]+ start/.test(lines[k])) return true;
    }
    return false;
  };
  const toolDirOf = (file) => rel(file).match(/^src\/components\/tools\/([^/]+)\//)?.[1];
  const slugPatterns = disabled.map((id) => ({
    id,
    re: new RegExp(`/(?:${LOCALES.join("|")})/(?:${Object.values(slugsOf(id)).map(escape).join("|")})(?![a-z0-9-])`),
  }));

  for (const file of sourceFiles()) {
    const path = rel(file);
    if (path === "src/config/tools.ts") continue;
    const owner = toolDirOf(file);
    if (owner && disabled.includes(owner)) continue; // code of a disabled tool is not shipped
    const lines = read(file).split("\n");
    lines.forEach((line, i) => {
      if (inRegion(lines, i)) return;
      for (const id of disabled) {
        if (new RegExp(`(toolPath|getTool|handoff\\.put)\\(\\s*"${escape(id)}"`).test(line))
          found.push({ kind: "code link", id, where: `${path}:${i + 1}`, line: line.trim() });
      }
      if (/\.(spec|test)\.tsx?$/.test(path))
        for (const { id, re } of slugPatterns)
          if (re.test(line)) found.push({ kind: "test", id, where: `${path}:${i + 1}`, line: line.trim() });
    });
  }

  // Unit tests of utility modules that only disabled tools use.
  // Both "@/lib/utils/x/y" and relative imports between utility modules ("../x/y").
  const importsOf = (file) =>
    [...read(file).matchAll(/from "((?:@\/|\.\.?\/)[^"]+)"/g)]
      .map(([, spec]) => (spec.startsWith("@/") ? `src/${spec.slice(2)}` : rel(join(dirname(file), spec))))
      .filter((p) => p.startsWith("src/lib/utils/"))
      .map((p) => p.slice("src/lib/utils/".length));
  const users = new Map();
  for (const file of sourceFiles()) {
    if (/\.(test|spec)\.tsx?$/.test(file)) continue;
    const owner = toolDirOf(file) ?? `shared:${rel(file)}`;
    for (const mod of importsOf(file)) users.set(mod, new Set([...(users.get(mod) ?? []), owner]));
  }
  for (const [mod, owners] of users) {
    if (![...owners].every((o) => disabled.includes(o))) continue;
    const base = mod.split("/").pop();
    const modDir = `src/lib/utils/${mod.split("/").slice(0, -1).join("/")}`;
    for (const test of sourceFiles().filter((f) => f.endsWith(".test.ts"))) {
      // "./x" only means this module when the test sits in the module's folder.
      const sameDir = rel(dirname(test)) === modDir;
      const pattern = new RegExp(`from "@/lib/utils/${escape(mod)}"${sameDir ? `|from "\\./${escape(base)}"` : ""}`);
      const lines = read(test).split("\n");
      lines.forEach((line, i) => {
        if (!inRegion(lines, i) && pattern.test(line))
          found.push({
            kind: "unit test",
            id: [...owners].join(","),
            where: `${rel(test)}:${i + 1}`,
            line: `imports ${mod}`,
          });
      });
    }
  }

  // Configs and general texts.
  const lhci = join(ROOT, "lighthouserc.json");
  for (const { id, re } of slugPatterns) {
    read(lhci)
      .split("\n")
      .forEach(
        (line, i) =>
          re.test(line) && found.push({ kind: "config", id, where: `lighthouserc.json:${i + 1}`, line: line.trim() }),
      );
  }
  for (const l of LOCALES) {
    const file = join(ROOT, `src/i18n/messages/${l}.json`);
    read(file)
      .split("\n")
      .forEach((line, i) => {
        for (const { id, re } of slugPatterns)
          if (re.test(line))
            found.push({ kind: "text", id, where: `${rel(file)}:${i + 1}`, line: line.trim().slice(0, 120) });
      });
  }
  return found;
}

// ---------------------------------------------------------------- commands

function status() {
  const { ids, enabled, disabled } = readPlan();
  const active = activeIds();
  const toEnable = enabled.filter((id) => !active.includes(id));
  const toDisable = disabled.filter((id) => active.includes(id));
  console.log(`docs/tools.md: ${enabled.length} enabled, ${disabled.length} disabled (of ${ids.length})`);
  console.log(`registry now:  ${active.length} active`);
  console.log(`to enable  (${toEnable.length}): ${toEnable.join(", ") || "-"}`);
  console.log(`to disable (${toDisable.length}): ${toDisable.join(", ") || "-"}`);
  const refs = scanReferences(enabled, disabled);
  console.log(`\nReferences to disabled tools outside add-doc regions (${refs.length}):`);
  for (const r of refs) console.log(`  [${r.kind}] ${r.id}  ${r.where}  ${r.line}`);
  const marked = [];
  for (const file of sourceFiles()) {
    for (const m of read(file).matchAll(/add-doc:off ([a-z0-9-]+) start/g))
      if (enabled.includes(m[1])) marked.push(`${rel(file)} (${m[1]})`);
  }
  console.log(`\nRegions that apply will uncomment (${marked.length}):`);
  for (const m of marked) console.log(`  ${m}`);
}

function apply() {
  const { ids, enabled, disabled } = readPlan();
  if (enabled.length === 0) fail("docs/tools.md has no checked tool: the site needs at least one");

  // 1. Uncomment every region of enabled tools (registry, tests, anything else).
  const uncommented = [];
  for (const file of sourceFiles()) {
    let text = read(file);
    let total = 0;
    for (const id of enabled) {
      const [next, n] = uncommentRegions(text, id);
      text = next;
      total += n;
    }
    if (total) {
      writeFileSync(file, text);
      uncommented.push(`${rel(file)} (${total})`);
    }
  }

  // 2. Comment registry entries of disabled tools.
  const lines = read(REGISTRY).split("\n");
  const commented = [];
  for (const id of disabled) {
    const i = lines.indexOf(`    id: "${id}",`);
    if (i < 0) continue; // already commented
    if (lines[i - 1] !== "  {") fail(`unexpected registry layout before "${id}"`);
    const end = lines.indexOf("  },", i);
    commentRange(lines, i - 1, end, id);
    commented.push(id);
  }
  writeFileSync(REGISTRY, syncIconImports(lines.join("\n")));

  // 3. MDX links and the counter in the plan.
  const mdx = syncMdxLinks(enabled, disabled);
  writeFileSync(
    PLAN,
    read(PLAN).replace(/\*\*Released: \d+ of \d+\.\*\*/, `**Released: ${enabled.length} of ${ids.length}.**`),
  );

  console.log(`Uncommented regions: ${uncommented.join(", ") || "-"}`);
  console.log(`Commented in the registry: ${commented.join(", ") || "-"}`);
  console.log(`MDX links updated: ${mdx.join(", ") || "-"}`);
  console.log(`Active tools now: ${activeIds().length}`);
}

function commentCommand([file, from, to, id]) {
  if (!file || !from || !to || !id) fail("usage: comment <file> <fromLine> <toLine> <id>");
  if (!allIds().includes(id)) fail(`unknown tool id "${id}"`);
  const path = join(ROOT, file);
  const lines = read(path).split("\n");
  const a = Number(from) - 1;
  const b = Number(to) - 1;
  if (!(a >= 0 && b >= a && b < lines.length)) fail(`invalid range ${from}-${to} (file has ${lines.length} lines)`);
  commentRange(lines, a, b, id);
  writeFileSync(path, lines.join("\n"));
  console.log(`Commented ${file}:${from}-${to} as "${id}"`);
}

async function verify(args) {
  const port = Number(args[args.indexOf("--port") + 1]) || 3310;
  const base = `http://localhost:${port}`;
  const { enabled, disabled } = readPlan();
  const active = activeIds();
  const problems = [];
  if (active.join() !== enabled.join())
    problems.push(`registry (${active.length}) does not match docs/tools.md (${enabled.length}): run apply`);

  // A server left on the port would answer instead of the fresh build.
  try {
    await fetch(base, { signal: AbortSignal.timeout(1000) });
    fail(`port ${port} is already in use: stop that server or pass --port <free port>`);
  } catch {
    // Nothing listening: good.
  }

  const server = spawn("npx", ["next", "start", "-p", String(port)], {
    cwd: ROOT,
    shell: true,
    stdio: "ignore",
    detached: process.platform !== "win32",
  });
  let exited = false;
  server.on("exit", () => (exited = true));
  // Synchronous, so the server is really gone before this process exits.
  const stop = () => {
    if (process.platform === "win32")
      spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else
      try {
        process.kill(-server.pid);
      } catch {
        // Already stopped.
      }
  };
  try {
    for (let i = 0; ; i++) {
      try {
        if ((await fetch(`${base}/en`)).ok) break;
      } catch {}
      if (exited || i > 90) throw new Error("next start did not answer (run `npm run build` first)");
      await new Promise((r) => setTimeout(r, 1000));
    }

    const enabledPaths = enabled.flatMap((id) => LOCALES.map((l) => `/${l}/${slugsOf(id)[l]}`));
    const disabledPaths = disabled.flatMap((id) => LOCALES.map((l) => ({ id, path: `/${l}/${slugsOf(id)[l]}` })));
    const disabledRe = disabledPaths.map(({ id, path }) => ({
      id,
      path,
      re: new RegExp(`${escape(path)}(?![a-z0-9-])`),
    }));
    const leaks = (where, text) => {
      for (const { path, re } of disabledRe) if (re.test(text)) problems.push(`${where} mentions ${path}`);
      for (const id of disabled)
        if (text.includes(`"${id}":{"name"`)) problems.push(`${where} ships the messages of "${id}"`);
    };

    // Sitemap: exactly the enabled tools (plus home, about and the MCP page), hreflang included.
    const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
    const locs = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1]);
    const toolLocs = locs.filter((p) => !/^\/(en|es|fr|pt)(\/(about|mcp))?$/.test(p));
    const missing = enabledPaths.filter((p) => !toolLocs.includes(p));
    const extra = toolLocs.filter((p) => !enabledPaths.includes(p));
    if (missing.length) problems.push(`sitemap is missing ${missing.join(", ")}`);
    if (extra.length) problems.push(`sitemap lists tools that are not enabled: ${extra.join(", ")}`);
    leaks("sitemap.xml", sitemap);

    const llms = await (await fetch(`${base}/llms.txt`)).text();
    leaks("llms.txt", llms);
    for (const id of enabled) if (!llms.includes(`/en/${slugsOf(id).en}`)) problems.push(`llms.txt is missing ${id}`);

    // Disabled tools: no page and no social image.
    for (const { path } of disabledPaths) {
      for (const url of [path, `${path}/opengraph-image`]) {
        const res = await fetch(base + url, { redirect: "manual" });
        if (res.status !== 404) problems.push(`${url} answers ${res.status} instead of 404`);
      }
    }

    // Every published page: no link, URL or messages of a disabled tool.
    const pages = [...LOCALES.flatMap((l) => [`/${l}`, `/${l}/about`, `/${l}/mcp`]), ...enabledPaths];
    for (let i = 0; i < pages.length; i += 6) {
      await Promise.all(
        pages.slice(i, i + 6).map(async (p) => {
          const res = await fetch(base + p);
          if (res.status !== 200) problems.push(`${p} answers ${res.status}`);
          leaks(p, await res.text());
        }),
      );
    }
    console.log(`Checked sitemap, llms.txt, ${disabledPaths.length * 2} disabled URLs and ${pages.length} pages.`);
  } finally {
    stop();
  }
  if (problems.length) fail(`SEO check failed (${problems.length}):\n  ${[...new Set(problems)].join("\n  ")}`);
  console.log("SEO check passed: only enabled tools are published.");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

const [command, ...args] = process.argv.slice(2);
if (command === "status") status();
else if (command === "apply") apply();
else if (command === "comment") commentCommand(args);
else if (command === "verify") await verify(args);
else fail("usage: add-doc.mjs status | apply | comment <file> <from> <to> <id> | verify [--port N]");
