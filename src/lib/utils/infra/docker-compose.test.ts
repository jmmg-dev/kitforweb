import { describe, expect, it } from "vitest";
import { composeToDockerRun } from "./compose-to-run";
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

describe("docker run → Compose: splitting commands", () => {
  const images = (text: string) => service(text).services.map((s) => s.service.image);

  it("joins continuations and drops comments", () => {
    expect(images("# web\ndocker run \\\n  -d nginx # latest\ndocker run `\n redis\ndocker run ^\r\n mongo")).toEqual([
      "nginx",
      "redis",
      "mongo",
    ]);
  });

  it("separates by && and ; but not inside quotes", () => {
    const { services } = service("docker run a && docker run b; docker run c sh -c 'x && y; z'");
    expect(services.map((s) => s.service.image)).toEqual(["a", "b", "c"]);
    expect(services[2].service.command).toEqual(["sh", "-c", "x && y; z"]);
  });

  it("escapes the dollars the shell keeps and leaves the variables", () => {
    const yaml = toCompose(
      service(
        `docker run -v "$(pwd)/a:/a" -v \`pwd\`/b:/b -e 'P=pa$w' -e "Q=\\$5" -e "H=$HOME" -e "E=$" -e N=$'x\\'$y' -l 'k$=v' nginx`,
      ),
    );
    expect(yaml).toContain("${PWD}/a:/a");
    expect(yaml).toContain("${PWD}/b:/b");
    expect(yaml).toMatch(/P: "?pa\$\$w/);
    expect(yaml).toMatch(/Q: "?\$\$5/);
    expect(yaml).toMatch(/H: "?\$HOME/);
    expect(yaml).toMatch(/E: "?\$\$/);
    // Compose replaces variables in the values, not in the keys.
    expect(yaml).toContain('"k$": v');
  });

  it("reports the line of the command that fails", () => {
    expect(parseDockerRun("")).toEqual({ ok: false, error: "not-docker-run" });
    expect(parseDockerRun("docker run a\n\nls -la")).toEqual({ ok: false, error: "not-docker-run", line: 3 });
    expect(parseDockerRun("docker run a\ndocker run -d")).toEqual({ ok: false, error: "no-image", line: 2 });
    expect(parseDockerRun("docker network create x")).toEqual({ ok: false, error: "not-docker-run", line: 1 });
  });
});

describe("docker run → Compose: flag values", () => {
  it("accepts = after a short flag and boolean flags set to false", () => {
    const s = service("docker run -p=8082:80 -dp8080:80 --init=false --privileged=true -t=false -i nginx").services[0]
      .service;
    expect(s.ports).toEqual(["8082:80", "8080:80"]);
    expect(s).toMatchObject({ privileged: true, stdin_open: true });
    expect(s).not.toHaveProperty("init");
    expect(s).not.toHaveProperty("tty");
  });

  it("reads the cgroup, memory and namespace flags", () => {
    const { services, ignored } = service(
      "docker run --cgroup-parent p --blkio-weight 300 --oom-kill-disable --pids-limit 50 --memory-swap 1g --cpuset-cpus 0-1 --group-add audio --volumes-from db nginx",
    );
    expect(services[0].service).toMatchObject({
      cgroup_parent: "p",
      blkio_config: { weight: 300 },
      oom_kill_disable: true,
      pids_limit: 50,
      memswap_limit: "1g",
      cpuset: "0-1",
      group_add: ["audio"],
      volumes_from: ["db"],
    });
    expect(ignored).toEqual([]);
    expect(service("docker run --blkio-weight x nginx").services[0].service.blkio_config).toEqual({ weight: "x" });
  });
});

describe("docker run → Compose: build, network and volume commands", () => {
  it("adds the build to the service that uses the image", () => {
    const { services, ignored } = service(
      [
        "docker build -t api -f ./api/Dockerfile.dev --target prod --build-arg V=1 --no-cache ./api",
        "docker buildx build -t me/web:latest ./web",
        "docker build -t unused .",
        "docker run --name api api",
        "docker run --name web me/web:latest",
      ].join("\n"),
    );
    expect(services[0].service).toEqual({
      build: { context: "./api", dockerfile: "Dockerfile.dev", target: "prod", args: ["V=1"] },
      container_name: "api",
    });
    expect(services[1].service).toMatchObject({ image: "me/web:latest", build: "./web" });
    expect(ignored).toEqual(["--no-cache", "docker build"]);
  });

  it("writes the Dockerfile path from the build context", () => {
    const dockerfile = (args: string) =>
      (service(`docker build -t a ${args}\ndocker run a`).services[0].service.build as { dockerfile: string })
        .dockerfile;
    expect(dockerfile("-f docker/Dockerfile ./app")).toBe("../docker/Dockerfile");
    expect(dockerfile("-f /abs/Dockerfile ./app")).toBe("/abs/Dockerfile");
    expect(dockerfile("-f ../app/Dockerfile ../app")).toBe("Dockerfile");
    expect(dockerfile("-f Dockerfile.dev")).toBe("Dockerfile.dev");
  });

  it("declares the networks and volumes that are created, and connects the containers", () => {
    const { services, volumes, created, ignored } = service(
      [
        "docker network create --driver bridge --internal --subnet 10.0.0.0/16 back",
        "docker volume create data",
        "docker run --name a --network front nginx",
        "docker run --name b nginx",
        "docker run --name c --network host nginx",
        "docker network connect --alias api --ip 10.0.0.2 back a",
        "docker network connect back b",
        "docker network connect back c",
      ].join("\n"),
    );
    expect(created).toEqual({ back: { driver: "bridge", internal: true } });
    expect(volumes).toEqual(["data"]);
    expect(services[0].service.networks).toEqual({ front: {}, back: { aliases: ["api"] } });
    expect(services[1].service.networks).toEqual(["back"]);
    expect(ignored).toEqual(["--subnet", "--ip", "docker network connect"]);
  });

  it("reads back the commands written from a compose file", () => {
    const back = composeToDockerRun(`
services:
  api:
    build: { context: ./api, dockerfile: Dockerfile.dev }
    networks: [front, back]
  db:
    image: postgres
    environment: { PASSWORD: pa$$word }
    networks:
      back: { aliases: [database] }
networks:
  front: {}
  back: {}
`);
    if (!back.ok) throw new Error(back.error);
    const parsed = service(back.output);
    expect(parsed.ignored).toEqual([]);
    expect(parsed.services[0].service).toMatchObject({
      build: { context: "./api", dockerfile: "Dockerfile.dev" },
      networks: ["front", "back"],
    });
    const yaml = toCompose(parsed);
    expect(yaml).toContain("pa$$word");
    expect(yaml).not.toContain("external");
  });
});
