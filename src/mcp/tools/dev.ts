import { z } from "zod";
import { DEFAULT_REACT_OPTIONS, svgToReact } from "@/lib/utils/image/svg-to-react";
import { checkRange, sortVersions } from "@/lib/utils/http/semver";
import { parseChmodInput, risks, symbolicExpression, toOctal, toSymbolic } from "@/lib/utils/infra/chmod";
import { cidrContains, parseCidr, splitCidr } from "@/lib/utils/infra/cidr";
import { composeToDockerRun } from "@/lib/utils/infra/compose-to-run";
import { parseDockerRun, toCompose } from "@/lib/utils/infra/docker-compose";
import { htmlToJsx } from "@/lib/utils/text/html-to-jsx";
import { jsxToHtml } from "@/lib/utils/text/jsx-to-html";
import { defineTool, flag, onPage, text } from "../define";

const DOCKER_ERRORS = {
  "not-docker-run": "The input is not a docker run command.",
  "no-image": "The command has no image.",
  quotes: "There is a quote that is never closed.",
  yaml: "The YAML is not valid.",
  "no-services": "The file has no services.",
} as const;
const atLine = (message: string, line?: number) => (line === undefined ? message : `${message} (line ${line})`);

export const dockerCompose = defineTool({
  description: "Convert between docker run commands and a Docker Compose file in both directions.",
  input: {
    to: z
      .enum(["compose", "run"])
      .describe('Target: "compose" when the input is docker run, "run" when it is a Compose file.'),
    input: text("The commands or the file, with placeholders instead of its passwords."),
  },
  run({ to, input }) {
    if (to === "run") {
      const link = { main: input, direction: "1" };
      const r = composeToDockerRun(input);
      if (!r.ok) return { valid: false, lines: [atLine(DOCKER_ERRORS[r.error], r.line)], link };
      return {
        valid: true,
        lines: r.ignored.length ? [`Keys without equivalent in docker run: ${r.ignored.join(", ")}`] : [],
        code: [{ lang: "bash", title: "Compose → docker run", text: r.output }],
        link,
      };
    }
    const link = { main: input, direction: "0" };
    const r = parseDockerRun(input);
    if (!r.ok) return { valid: false, lines: [atLine(DOCKER_ERRORS[r.error], r.line)], link };
    const { ignored } = r.compose;
    return {
      valid: true,
      lines: ignored.length ? [`Options without equivalent in Compose: ${ignored.join(" ")}`] : [],
      code: [{ lang: "yaml", title: "docker run → Compose", text: toCompose(r.compose) }],
      link,
    };
  },
});

export const cidr = defineTool({
  description:
    "Calculate an IPv4 or IPv6 network: range, mask, broadcast and usable hosts. Also checks whether an address belongs to it and splits it into subnets.",
  input: {
    cidr: z.string().min(1).max(100).describe("The network, such as 10.0.0.0/22."),
    address: z.string().max(60).optional().describe("An address to look for in the network."),
    split_prefix: z.number().int().min(1).max(128).optional().describe("Prefix of the subnets to split it into."),
  },
  run({ cidr: main, address, split_prefix: prefix }) {
    const link = { main, probe: address ?? "", split: prefix ? String(prefix) : "none" };
    const r = parseCidr(main);
    if (!r.ok) return { valid: false, lines: [`It is not a valid network (${r.error}).`], link };
    const { network, netmask, broadcast, firstHost, lastHost, total, usable, scope } = r.info;
    const contains = address ? cidrContains(r.info, address) : null;
    const subnets = prefix ? splitCidr(r.info, prefix, 64) : null;
    const data = { network, netmask, broadcast, firstHost, lastHost, total, usable, scope };
    return {
      valid: true,
      lines: [
        ...(contains?.ok ? [`${address} ${contains.contains ? "belongs" : "does not belong"} to the network`] : []),
        ...(contains && !contains.ok ? [`${address}: ${contains.error}`] : []),
        ...(subnets ? [`${subnets.total} subnets /${prefix}: ${subnets.subnets.join(", ")}`] : []),
      ],
      code: [{ lang: "json", text: JSON.stringify(data, null, 2) }],
      link,
    };
  },
});

export const chmod = defineTool({
  description: "Convert Unix permissions between octal (755) and symbolic (rwxr-xr-x), and warn about unsafe ones.",
  input: { permissions: z.string().min(1).max(200).describe("755, rwxr-xr-x, u+x or a whole chmod command.") },
  run({ permissions: main }) {
    const link = { main };
    const r = parseChmodInput(main);
    if (!r.ok) return { valid: false, lines: ["They are not valid permissions."], link };
    const { perms } = r;
    return {
      valid: true,
      lines: [
        `${toOctal(perms)} = ${toSymbolic(perms)} = ${symbolicExpression(perms)}`,
        ...risks(perms).map((risk) => `Warning: ${risk}`),
      ],
      link,
    };
  },
});

export const semver = defineTool({
  description: "Check whether a version satisfies an npm range, and sort versions.",
  input: {
    range: z.string().min(1).max(500).describe("The range, such as ^1.2.0."),
    version: z.string().max(100).describe("The version to check."),
    include_prerelease: flag("Accept prerelease versions."),
    list: z.array(z.string().max(100)).max(200).optional().describe("Versions to sort."),
  },
  run({ range: main, version, include_prerelease: pre = false, list = [] }) {
    const link = { main, version, pre, list: list.join("\n") };
    const r = checkRange(version, main, pre);
    if (!r.ok) return { valid: false, lines: [`The ${r.error} is not valid.`], link };
    const lines = [`${version} ${r.satisfies ? "satisfies" : "does not satisfy"} ${main}`];
    if (list.length) lines.push(`Sorted: ${sortVersions(list).sorted.join(", ")}`);
    return { valid: true, lines, link };
  },
});

export const htmlToJsxTool = defineTool({
  description: "Convert between HTML and JSX in both directions.",
  input: {
    to: z.enum(["jsx", "html"]).describe('Target: "jsx" when the input is HTML, "html" when the input is JSX.'),
    input: text("The HTML or the JSX."),
    component_name: z.string().max(100).optional().describe("Only to JSX: wrap it in a component with this name."),
  },
  run({ to, input, component_name: component }) {
    const toHtml = to === "html";
    const link = { main: input, direction: toHtml ? "1" : "0", wrap: Boolean(component), name: component };
    const r = toHtml ? jsxToHtml(input) : htmlToJsx(input, { component, uncontrolled: true });
    if (!r.ok) return { valid: false, lines: ["There is nothing to convert in the input."], link };
    return { valid: true, lines: r.warnings.map((w) => `Warning: ${w}`), code: [{ lang: to, text: r.output }], link };
  },
});

export const svgToReactTool = defineTool({
  description: "Convert between an SVG and a React component in both directions.",
  input: {
    to: z.enum(["react", "svg"]).describe('Target: "react" when the input is SVG, "svg" when it is a component.'),
    input: text("The SVG or the component."),
    name: z.string().min(1).max(100).optional().describe("Only to React: component name (default Icon)."),
    typescript: flag("Only to React (default true)."),
    current_color: flag("Only to React: replace the colors with currentColor (default true)."),
  },
  run({ to, input, name = "Icon", typescript = true, current_color: currentColor = true }) {
    if (to === "svg") {
      const link = { main: input, direction: "1" };
      const back = jsxToHtml(input, { mode: "svg" });
      if (!back.ok) return { valid: false, lines: ["The component has no SVG."], link };
      return { valid: true, code: [{ lang: "svg", text: back.output }], link };
    }
    const options = { ...DEFAULT_REACT_OPTIONS, name, typescript, currentColor };
    const link = { main: input, direction: "0", options };
    const r = svgToReact(input, options);
    if (!r.ok) {
      const error = r.error === "name" ? "The component name is not valid." : "The input is not an SVG.";
      return { valid: false, lines: [error], link };
    }
    return { valid: true, code: [{ lang: "tsx", text: r.output }], link };
  },
});

export const playground = defineTool({
  description: "Open HTML, CSS and JavaScript in the playground, which runs them with a live preview and a console.",
  input: {
    html: z.string().max(50_000).optional(),
    css: z.string().max(50_000).optional(),
    js: z.string().max(50_000).optional(),
  },
  run({ html = "", css = "", js = "" }) {
    if (!html && !css && !js) return { valid: false, lines: ["At least one of html, css or js is required."] };
    const source = { html, css, js, libraries: [], imports: [], module: false };
    return { lines: ["The page runs the code in an isolated preview."], link: { main: JSON.stringify(source) } };
  },
});

export const keyboard = defineTool({
  description: "Get the page that shows the key, code and modifiers of every key the user presses.",
  input: {},
  run: () => onPage("The user presses the keys on the page."),
});
