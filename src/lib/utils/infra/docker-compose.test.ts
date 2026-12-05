import { describe, expect, it } from "vitest";
import { parseDockerRun, toCompose, toYaml } from "./docker-compose";

function service(cmd: string) {
  const r = parseDockerRun(cmd);
  if (!r.ok) throw new Error(r.error);
  return r.compose;
}

describe("docker run → Compose: flags", () => {
  it("reads --mount in every spelling", () => {
    const { services, volumes } = service(
      "docker run --mount src=data,dst=/data,ro --mount type=bind,source=./x,destination=/x,readonly=false nginx",
    );
    expect(services[0].service.volumes).toEqual([
      { source: "data", target: "/data", read_only: true },
      { type: "bind", source: "./x", target: "/x", read_only: false },
    ]);
    expect(volumes).toEqual([]);
  });

  it("skips the end-of-options marker", () => {
    expect(service("docker run -d -- nginx").services[0].service.image).toBe("nginx");
  });

  it("splits grouped short flags that take values", () => {
    const { services, ignored } = service("docker run -dip 80:80 -xz nginx");
    expect(services[0].service).toMatchObject({ stdin_open: true, ports: ["80:80"] });
    expect(ignored).toEqual(["-x", "-z"]);
  });

  it("reads labels, sysctls and log options", () => {
    const s = service(
      "docker run -l a=1 --label flag --sysctl net.ipv4.ip_forward=1 --log-opt max-size=10m --ulimit nofile=1024 nginx",
    ).services[0].service;
    expect(s.labels).toEqual({ a: "1", flag: "" });
    expect(s.sysctls).toEqual({ "net.ipv4.ip_forward": "1" });
    expect(s.logging).toEqual({ options: { "max-size": "10m" } });
    expect(s.ulimits).toEqual({ nofile: 1024 });
  });

  it("keeps the environment as a list when a variable has no value", () => {
    expect(service("docker run -e A=1 -e B nginx").services[0].service.environment).toEqual(["A=1", "B"]);
  });

  it("keeps non-numeric cpus, shares and GPU counts as text", () => {
    const s = service("docker run --cpus x --cpu-shares y --gpus device=0 --stop-timeout 1m nginx").services[0].service;
    expect(s).toMatchObject({ cpus: "x", cpu_shares: "y", stop_grace_period: "1m" });
    expect(JSON.stringify(s.deploy)).toContain('"count":"device=0"');
  });

  it("disables the health check", () => {
    expect(service("docker run --no-healthcheck nginx").services[0].service.healthcheck).toEqual({ disable: true });
  });

  it("uses container: network modes", () => {
    expect(service("docker run --network container:db nginx").services[0].service.network_mode).toBe("container:db");
  });
});

describe("docker run → Compose: YAML", () => {
  it("writes empty lists and maps, nested lists and nested maps inside lists", () => {
    expect(toYaml({ a: [], b: {}, c: [["x", 1]], d: [{ k: { n: 1 }, l: [1] }] })).toBe(
      ["a: []", "b: {}", "c:", '  - ["x",1]', "d:", "  - k:", "      n: 1", "    l:", "      - 1", ""].join("\n"),
    );
  });

  it("declares named volumes and external networks", () => {
    const yaml = toCompose(service("docker run -v data:/data --network web --network-alias api nginx"));
    expect(yaml).toContain("volumes:\n  data: {}");
    expect(yaml).toContain("networks:\n  web:\n    external: true");
    expect(yaml).toContain("      web:\n        aliases:\n          - api");
  });
});
