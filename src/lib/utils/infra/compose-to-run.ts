import { parseDocument } from "yaml";
import { shellQuote } from "../shell/quote";
import { tokenize } from "../shell/tokenize";

/**
 * A docker-compose.yml back into the `docker run` commands that start the same
 * containers: one per service, in dependency order, plus the network Compose
 * creates so the services reach each other by name.
 */

export type ComposeToRunResult =
  { ok: true; output: string; ignored: string[] } | { ok: false; error: "yaml" | "no-services"; line?: number };

type Map = Record<string, unknown>;

const isMap = (v: unknown): v is Map => v !== null && typeof v === "object" && !Array.isArray(v);
const list = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Stands for "$$", the way Compose writes a literal "$". */
const LITERAL_DOLLAR = "\uE000";

/**
 * Quotes a value of the file for the shell. Compose replaces ${VAR} from the environment: double
 * quotes let the shell do the same, with any literal "$" escaped.
 */
function quote(value: string): string {
  const v = value.replaceAll("$$", LITERAL_DOLLAR);
  if (/\$\{?\w/.test(v)) return shellQuote(v, { expand: true }).replaceAll(LITERAL_DOLLAR, "\\$");
  return shellQuote(v.replaceAll(LITERAL_DOLLAR, "$"));
}

/** The arguments of a command or entrypoint, written as a list or as text that Compose splits. */
const words = (v: unknown): string[] => (typeof v === "string" ? (tokenize(v) ?? v.split(/\s+/)) : list(v).map(text));

/** The Dockerfile path as `docker build` takes it: Compose reads it from the context, not from here. */
function dockerfilePath(context: string, file: string): string {
  const remote = /^(https?:|git@|git:|ssh:|github\.com\/)/.test(context);
  if (remote || context === "." || /^(\/|[A-Za-z]:[\\/])/.test(file)) return file;
  return `${context.replace(/\/+$/, "")}/${file.replace(/^\.\//, "")}`;
}

const text = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));

/** `KEY: value` maps and `- KEY=value` lists both become KEY=value strings. */
function pairs(v: unknown, sep = "="): string[] {
  if (isMap(v)) return Object.entries(v).map(([k, x]) => (x === null || x === undefined ? k : `${k}${sep}${text(x)}`));
  return list(v).map(text);
}

/** Compose durations ("1m30s", "10s") as the seconds --stop-timeout takes. */
function seconds(v: unknown): string {
  if (typeof v === "number") return String(v);
  const s = String(v);
  let total = 0;
  let matched = false;
  for (const [, n, unit] of s.matchAll(/(\d+(?:\.\d+)?)(h|m|s|ms|us)/g)) {
    matched = true;
    total += Number(n) * ({ h: 3600, m: 60, s: 1, ms: 0.001, us: 0.000001 }[unit] ?? 1);
  }
  return matched ? String(Math.round(total)) : s;
}

/** Keys of a service that have no `docker run` equivalent. */
const NO_EQUIVALENT = new Set([
  "depends_on",
  "profiles",
  "scale",
  "configs",
  "secrets",
  "extends",
  "develop",
  "links",
  "external_links",
  "post_start",
  "pre_stop",
  "attach",
  "x-",
]);

/** Keys handled below; anything else is reported as ignored. */
const HANDLED = new Set([
  "image",
  "build",
  "container_name",
  "ports",
  "expose",
  "environment",
  "env_file",
  "volumes",
  "networks",
  "network_mode",
  "restart",
  "hostname",
  "user",
  "working_dir",
  "platform",
  "pull_policy",
  "pid",
  "ipc",
  "stop_signal",
  "stop_grace_period",
  "shm_size",
  "mem_limit",
  "mem_reservation",
  "cpus",
  "cpu_shares",
  "entrypoint",
  "command",
  "labels",
  "extra_hosts",
  "dns",
  "dns_search",
  "cap_add",
  "cap_drop",
  "devices",
  "tmpfs",
  "security_opt",
  "sysctls",
  "ulimits",
  "stdin_open",
  "tty",
  "privileged",
  "read_only",
  "init",
  "healthcheck",
  "logging",
  "deploy",
  "cgroup_parent",
  "blkio_config",
  "userns_mode",
  "oom_kill_disable",
  "pids_limit",
  "memswap_limit",
  "mem_swappiness",
  "oom_score_adj",
  "cpuset",
  "cpu_period",
  "cpu_quota",
  "domainname",
  "mac_address",
  "runtime",
  "isolation",
  "cgroup",
  "uts",
  "group_add",
  "volumes_from",
  "dns_opt",
  "device_cgroup_rules",
]);

function port(p: unknown): string {
  if (!isMap(p)) return text(p);
  const host = p.host_ip ? `${text(p.host_ip)}:` : "";
  const published = p.published !== undefined ? `${text(p.published)}:` : "";
  const protocol = p.protocol && p.protocol !== "tcp" ? `/${text(p.protocol)}` : "";
  return `${host}${published}${text(p.target)}${protocol}`;
}

function volume(v: unknown): [flag: string, value: string] {
  if (!isMap(v)) return ["-v", text(v)];
  const parts = [`type=${text(v.type ?? "volume")}`];
  if (v.source !== undefined) parts.push(`source=${text(v.source)}`);
  if (v.target !== undefined) parts.push(`target=${text(v.target)}`);
  if (v.read_only) parts.push("readonly");
  return ["--mount", parts.join(",")];
}

function healthCommand(test: unknown): string | null {
  if (typeof test === "string") return test;
  const [kind, ...rest] = list(test).map(text);
  if (kind === "NONE") return null;
  if (kind === "CMD-SHELL") return rest.join(" ");
  if (kind === "CMD") return rest.map((r) => shellQuote(r)).join(" ");
  return [kind, ...rest].join(" ");
}

/** Services after the ones they depend on (depends_on), keeping the file order otherwise. */
function ordered(services: Map): string[] {
  const names = Object.keys(services);
  const out: string[] = [];
  const visiting = new Set<string>();
  const visit = (name: string) => {
    if (out.includes(name) || visiting.has(name) || !(name in services)) return;
    visiting.add(name);
    const svc = services[name];
    const deps = isMap(svc)
      ? isMap(svc.depends_on)
        ? Object.keys(svc.depends_on)
        : list(svc.depends_on).map(text)
      : [];
    deps.forEach(visit);
    out.push(name);
  };
  names.forEach(visit);
  return out;
}

export function composeToDockerRun(yamlText: string): ComposeToRunResult {
  const doc = parseDocument(yamlText, { merge: true });
  if (doc.errors.length > 0) return { ok: false, error: "yaml", line: doc.errors[0].linePos?.[0].line };
  const root = doc.toJS({ maxAliasCount: 100 }) as unknown;
  if (!isMap(root) || !isMap(root.services) || Object.keys(root.services).length === 0)
    return { ok: false, error: "no-services" };
  const services = root.services;
  const topNetworks = isMap(root.networks) ? root.networks : {};
  const ignored = new Set<string>();
  const commands: string[] = [];
  const networksToCreate = new Set<string>();
  const connects: string[] = [];
  const builds: string[] = [];

  // Compose puts every service on one network where they find each other by name;
  // plain `docker run` containers on the default bridge cannot, so create one.
  const DEFAULT_NETWORK = "app-network";
  const needsDefault = (svc: Map) => !svc.network_mode && svc.networks === undefined;
  const useDefault =
    Object.keys(services).length > 1 && Object.values(services).some((s) => isMap(s) && needsDefault(s));

  for (const name of ordered(services)) {
    const svc = isMap(services[name]) ? (services[name] as Map) : {};
    const container = svc.container_name ? text(svc.container_name) : name;
    const args: string[] = ["docker run -d", `--name ${quote(container)}`];
    const add = (flag: string, value: unknown) => args.push(`${flag} ${quote(text(value))}`);

    for (const key of Object.keys(svc)) {
      if (key.startsWith("x-")) continue;
      if (NO_EQUIVALENT.has(key) || !HANDLED.has(key)) ignored.add(key);
    }

    // Networks: the first one at creation, the rest connected afterwards.
    if (svc.network_mode) add("--network", svc.network_mode);
    else if (svc.networks !== undefined) {
      const nets: [string, unknown][] = isMap(svc.networks)
        ? Object.entries(svc.networks)
        : list(svc.networks).map((n) => [text(n), null]);
      nets.forEach(([net, config], i) => {
        const real = isMap(topNetworks[net]) && topNetworks[net].name ? text(topNetworks[net].name) : net;
        if (!(isMap(topNetworks[net]) && topNetworks[net].external)) networksToCreate.add(real);
        const aliases = isMap(config) ? list(config.aliases).map(text) : [];
        if (i === 0) {
          add("--network", real);
          aliases.forEach((a) => add("--network-alias", a));
        } else
          connects.push(
            `docker network connect ${aliases.map((a) => `--alias ${quote(a)} `).join("")}${quote(real)} ${quote(container)}`,
          );
      });
    } else if (useDefault) {
      networksToCreate.add(DEFAULT_NETWORK);
      add("--network", DEFAULT_NETWORK);
    }

    for (const p of list(svc.ports)) add("-p", port(p));
    for (const p of list(svc.expose)) add("--expose", p);
    for (const e of pairs(svc.environment)) add("-e", e);
    for (const f of list(svc.env_file)) add("--env-file", isMap(f) ? f.path : f);
    for (const v of list(svc.volumes)) {
      const [flag, value] = volume(v);
      add(flag, value);
    }
    const simple: [string, string][] = [
      ["restart", "--restart"],
      ["hostname", "--hostname"],
      ["user", "--user"],
      ["working_dir", "--workdir"],
      ["platform", "--platform"],
      ["pull_policy", "--pull"],
      ["pid", "--pid"],
      ["ipc", "--ipc"],
      ["stop_signal", "--stop-signal"],
      ["shm_size", "--shm-size"],
      ["mem_limit", "--memory"],
      ["mem_reservation", "--memory-reservation"],
      ["cpus", "--cpus"],
      ["cpu_shares", "--cpu-shares"],
      ["cgroup_parent", "--cgroup-parent"],
      ["userns_mode", "--userns"],
      ["pids_limit", "--pids-limit"],
      ["memswap_limit", "--memory-swap"],
      ["mem_swappiness", "--memory-swappiness"],
      ["oom_score_adj", "--oom-score-adj"],
      ["cpuset", "--cpuset-cpus"],
      ["cpu_period", "--cpu-period"],
      ["cpu_quota", "--cpu-quota"],
      ["domainname", "--domainname"],
      ["mac_address", "--mac-address"],
      ["runtime", "--runtime"],
      ["isolation", "--isolation"],
      ["cgroup", "--cgroupns"],
      ["uts", "--uts"],
    ];
    for (const [key, flag] of simple) if (svc[key] !== undefined) add(flag, svc[key]);
    if (svc.stop_grace_period !== undefined) add("--stop-timeout", seconds(svc.stop_grace_period));
    for (const l of pairs(svc.labels)) add("-l", l);
    for (const h of pairs(svc.extra_hosts, ":")) add("--add-host", h.replace(/=/, ":"));
    for (const d of list(svc.dns)) add("--dns", d);
    for (const d of list(svc.dns_search)) add("--dns-search", d);
    for (const c of list(svc.cap_add)) add("--cap-add", c);
    for (const c of list(svc.cap_drop)) add("--cap-drop", c);
    for (const d of list(svc.devices)) add("--device", isMap(d) ? `${text(d.source)}:${text(d.target)}` : d);
    for (const t of list(svc.tmpfs)) add("--tmpfs", t);
    for (const s of list(svc.security_opt)) add("--security-opt", s);
    const repeated: [string, string][] = [
      ["group_add", "--group-add"],
      ["volumes_from", "--volumes-from"],
      ["dns_opt", "--dns-option"],
      ["device_cgroup_rules", "--device-cgroup-rule"],
    ];
    for (const [key, flag] of repeated) for (const v of list(svc[key])) add(flag, v);
    for (const s of pairs(svc.sysctls)) add("--sysctl", s);
    if (isMap(svc.ulimits))
      for (const [k, v] of Object.entries(svc.ulimits))
        add("--ulimit", isMap(v) ? `${k}=${text(v.soft)}:${text(v.hard)}` : `${k}=${text(v)}`);
    if (svc.stdin_open) args.push("-i");
    if (svc.tty) args.push("-t");
    if (svc.privileged) args.push("--privileged");
    if (svc.read_only) args.push("--read-only");
    if (svc.init) args.push("--init");
    if (svc.oom_kill_disable) args.push("--oom-kill-disable");
    if (isMap(svc.blkio_config)) {
      if (svc.blkio_config.weight !== undefined) add("--blkio-weight", svc.blkio_config.weight);
      for (const k of Object.keys(svc.blkio_config)) if (k !== "weight") ignored.add(`blkio_config.${k}`);
    }

    if (isMap(svc.healthcheck)) {
      const h = svc.healthcheck;
      const cmd = h.disable ? null : h.test !== undefined ? healthCommand(h.test) : undefined;
      if (cmd === null) args.push("--no-healthcheck");
      else {
        if (cmd !== undefined) add("--health-cmd", cmd);
        if (h.interval !== undefined) add("--health-interval", h.interval);
        if (h.timeout !== undefined) add("--health-timeout", h.timeout);
        if (h.retries !== undefined) add("--health-retries", h.retries);
        if (h.start_period !== undefined) add("--health-start-period", h.start_period);
      }
    }
    if (isMap(svc.logging)) {
      if (svc.logging.driver) add("--log-driver", svc.logging.driver);
      for (const o of pairs(svc.logging.options)) add("--log-opt", o);
    }
    if (isMap(svc.deploy)) {
      const resources = isMap(svc.deploy.resources) ? svc.deploy.resources : {};
      const limits = isMap(resources.limits) ? resources.limits : {};
      if (limits.memory !== undefined && svc.mem_limit === undefined) add("--memory", limits.memory);
      if (limits.cpus !== undefined && svc.cpus === undefined) add("--cpus", limits.cpus);
      if (limits.pids !== undefined && svc.pids_limit === undefined) add("--pids-limit", limits.pids);
      const reservations = isMap(resources.reservations) ? resources.reservations : {};
      const gpu = list(reservations.devices).find((d) => isMap(d) && list(d.capabilities).includes("gpu"));
      if (isMap(gpu)) add("--gpus", gpu.count === undefined || gpu.count === "all" ? "all" : gpu.count);
      for (const k of Object.keys(svc.deploy)) if (k !== "resources") ignored.add(`deploy.${k}`);
    }

    // The entrypoint flag takes only the program; its arguments go before the command.
    const entrypoint = words(svc.entrypoint);
    if (entrypoint.length > 0) add("--entrypoint", entrypoint[0]);

    let image = svc.image ? text(svc.image) : "";
    if (svc.build !== undefined) {
      // Build the image first and run it.
      image ||= name;
      const context = isMap(svc.build) ? text(svc.build.context ?? ".") : text(svc.build);
      const file =
        isMap(svc.build) && svc.build.dockerfile
          ? ` -f ${quote(dockerfilePath(context, text(svc.build.dockerfile)))}`
          : "";
      const options = isMap(svc.build)
        ? [
            ...(svc.build.target !== undefined ? [` --target ${quote(text(svc.build.target))}`] : []),
            ...pairs(svc.build.args).map((a) => ` --build-arg ${quote(a)}`),
          ].join("")
        : "";
      builds.push(`docker build -t ${quote(image)}${file}${options} ${quote(context)}`);
    }
    args.push(quote(image || name));
    const command = [...entrypoint.slice(1), ...words(svc.command)].map(quote);
    if (command.length > 0) args[args.length - 1] += ` ${command.join(" ")}`;
    commands.push(args.join(" \\\n  "));
  }

  const blocks = [
    ...builds,
    ...[...networksToCreate].map((n) => `docker network create ${quote(n)}`),
    ...commands,
    ...connects,
  ];
  return { ok: true, output: blocks.join("\n\n") + "\n", ignored: [...ignored] };
}
