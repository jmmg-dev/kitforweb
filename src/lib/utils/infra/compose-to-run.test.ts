import { describe, expect, it } from "vitest";
import { composeToDockerRun } from "./compose-to-run";

function run(yaml: string) {
  const r = composeToDockerRun(yaml);
  if (!r.ok) throw new Error(r.error);
  return r;
}

describe("Compose → docker run: errors", () => {
  it("reports YAML errors with their line and files without services", () => {
    expect(composeToDockerRun("services:\n  a: [")).toMatchObject({ ok: false, error: "yaml" });
    expect(composeToDockerRun("- a")).toEqual({ ok: false, error: "no-services" });
    expect(composeToDockerRun("services: {}")).toEqual({ ok: false, error: "no-services" });
  });
});

describe("Compose → docker run: every option", () => {
  const yaml = `
services:
  web:
    image: nginx:1.27
    container_name: front
    ports:
      - "80:80"
      - target: 443
        published: 8443
        host_ip: 127.0.0.1
        protocol: udp
      - target: 9000
        protocol: tcp
    expose: [3000]
    environment:
      API_URL: \${API_URL}
      DEBUG:
      LEVEL: 3
    env_file:
      - .env
      - path: extra.env
    volumes:
      - ./html:/usr/share/nginx/html:ro
      - type: bind
        source: ./conf
        target: /etc/nginx
        read_only: true
      - target: /cache
    restart: unless-stopped
    hostname: web
    user: "1000:1000"
    working_dir: /app
    platform: linux/amd64
    pull_policy: always
    pid: host
    ipc: host
    stop_signal: SIGTERM
    stop_grace_period: 1m30s
    shm_size: 64m
    mem_limit: 512m
    mem_reservation: 256m
    cpus: 0.5
    cpu_shares: 512
    labels:
      - traefik.enable=true
    extra_hosts:
      host.docker.internal: host-gateway
    dns: 8.8.8.8
    dns_search: [example.com]
    cap_add: [NET_ADMIN]
    cap_drop: [ALL]
    devices:
      - /dev/ttyUSB0:/dev/ttyUSB0
      - source: /dev/sda
        target: /dev/xvda
    tmpfs: /run
    security_opt: [no-new-privileges:true]
    sysctls:
      net.core.somaxconn: 1024
    ulimits:
      nproc: 65535
      nofile:
        soft: 1024
        hard: 2048
    stdin_open: true
    tty: true
    privileged: true
    read_only: true
    init: true
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
    logging:
      driver: json-file
      options:
        max-size: 10m
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 1g
          cpus: "2"
        reservations:
          devices:
            - capabilities: [gpu]
              count: 1
    entrypoint: ["/docker-entrypoint.sh", "--verbose"]
    command: ["nginx", "-g", "daemon off;"]
    depends_on: [db]
    secrets: [token]
    x-custom: 1
    unknown_key: 1
  db:
    image: postgres
`;

  it("writes each flag", () => {
    const { output, ignored } = run(yaml);
    for (const flag of [
      "--name front",
      "-p 80:80",
      "-p 127.0.0.1:8443:443/udp",
      "-p 9000",
      "--expose 3000",
      '-e "API_URL=${API_URL}"',
      "-e DEBUG",
      "-e LEVEL=3",
      "--env-file .env",
      "--env-file extra.env",
      "-v ./html:/usr/share/nginx/html:ro",
      "--mount type=bind,source=./conf,target=/etc/nginx,readonly",
      "--mount type=volume,target=/cache",
      "--restart unless-stopped",
      "--hostname web",
      "--user 1000:1000",
      "--workdir /app",
      "--platform linux/amd64",
      "--pull always",
      "--pid host",
      "--ipc host",
      "--stop-signal SIGTERM",
      "--stop-timeout 90",
      "--shm-size 64m",
      "--memory 512m",
      "--memory-reservation 256m",
      "--cpus 0.5",
      "--cpu-shares 512",
      "-l traefik.enable=true",
      "--add-host host.docker.internal:host-gateway",
      "--dns 8.8.8.8",
      "--dns-search example.com",
      "--cap-add NET_ADMIN",
      "--cap-drop ALL",
      "--device /dev/ttyUSB0:/dev/ttyUSB0",
      "--device /dev/sda:/dev/xvda",
      "--tmpfs /run",
      "--security-opt no-new-privileges:true",
      "--sysctl net.core.somaxconn=1024",
      "--ulimit nproc=65535",
      "--ulimit nofile=1024:2048",
      "-i",
      "-t",
      "--privileged",
      "--read-only",
      "--init",
      "--health-cmd 'curl -f http://localhost'",
      "--health-interval 30s",
      "--health-timeout 5s",
      "--health-retries 3",
      "--health-start-period 10s",
      "--log-driver json-file",
      "--log-opt max-size=10m",
      "--gpus 1",
      "--entrypoint /docker-entrypoint.sh",
    ])
      expect(output).toContain(`  ${flag} \\\n`);
    expect(output).toContain("nginx:1.27 --verbose nginx -g 'daemon off;'");
    // deploy limits do not repeat mem_limit / cpus.
    expect(output).not.toContain("--memory 1g");
    expect(ignored).toEqual(expect.arrayContaining(["depends_on", "secrets", "unknown_key", "deploy.replicas"]));
    expect(ignored).not.toContain("x-custom");
  });

  it("starts dependencies first, on a shared network", () => {
    const { output } = run(yaml);
    expect(output.startsWith("docker network create app-network\n\ndocker run -d \\\n  --name db")).toBe(true);
    expect(output.indexOf("--name db")).toBeLessThan(output.indexOf("--name front"));
  });
});

describe("Compose → docker run: networks", () => {
  it("creates the declared networks and connects the extra ones with aliases", () => {
    const { output } = run(`
services:
  api:
    image: api
    networks:
      front:
        aliases: [api.local]
      back:
        aliases: [internal]
      shared:
networks:
  front:
    name: real-front
  back: {}
  shared:
    external: true
`);
    expect(output).toContain("docker network create real-front");
    expect(output).toContain("docker network create back");
    expect(output).not.toContain("docker network create shared");
    expect(output).toContain("--network real-front \\\n  --network-alias api.local");
    expect(output).toContain("docker network connect --alias internal back api");
    expect(output).toContain("docker network connect shared api");
  });

  it("accepts a list of networks and network_mode", () => {
    const { output } = run(`
services:
  a:
    image: a
    networks: [n1]
  b:
    image: b
    network_mode: host
`);
    expect(output).toContain("--network n1");
    expect(output).toContain("--network host");
    expect(output).not.toContain("app-network");
  });

  it("needs no network for a single service", () => {
    expect(run("services:\n  a:\n    image: a\n").output).toBe("docker run -d \\\n  --name a \\\n  a\n");
  });
});

describe("Compose → docker run: builds, commands and health", () => {
  it("builds images that are not pulled", () => {
    const { output } = run(`
services:
  app:
    build:
      context: ./app
      dockerfile: Dockerfile.dev
  worker:
    build: ./worker
  plain:
    build: {}
`);
    expect(output).toContain("docker build -t app -f ./app/Dockerfile.dev ./app");
    expect(output).toContain("docker build -t worker ./worker");
    expect(output).toContain("docker build -t plain .");
  });

  it("splits a string entrypoint and keeps a string command", () => {
    const { output } = run(`
services:
  a:
    image: a
    entrypoint: sh -c
    command: echo hi
`);
    expect(output).toContain("--entrypoint sh");
    expect(output).toContain("a -c echo hi");
  });

  it("writes the health check commands of each form", () => {
    const health = (test: string) =>
      run(`services:\n  a:\n    image: a\n    healthcheck:\n      test: ${test}\n`).output.split("\n");
    expect(health('["CMD-SHELL", "curl -f localhost || exit 1"]')).toContain(
      "  --health-cmd 'curl -f localhost || exit 1' \\",
    );
    expect(health("pg_isready")).toContain("  --health-cmd pg_isready \\");
    expect(health('["NONE"]')).toContain("  --no-healthcheck \\");
    expect(health('["other", "x"]')).toContain("  --health-cmd 'other x' \\");
    const disabled = run("services:\n  a:\n    image: a\n    healthcheck:\n      disable: true\n").output;
    expect(disabled).toContain("--no-healthcheck");
    const onlyInterval = run("services:\n  a:\n    image: a\n    healthcheck:\n      interval: 5s\n").output;
    expect(onlyInterval).toContain("--health-interval 5s");
    expect(onlyInterval).not.toContain("--health-cmd");
  });

  it("uses deploy limits, all GPUs and plain durations", () => {
    const { output } = run(`
services:
  a:
    image: a
    stop_grace_period: 45
    deploy:
      resources:
        limits: { memory: 1g, cpus: "2" }
        reservations:
          devices:
            - capabilities: [gpu]
  b:
    image: b
    stop_grace_period: soon
    depends_on:
      a:
        condition: service_started
    deploy: {}
  c: null
`);
    expect(output).toContain("--stop-timeout 45");
    expect(output).toContain("--stop-timeout soon");
    expect(output).toContain("--memory 1g");
    expect(output).toContain("--cpus 2");
    expect(output).toContain("--gpus all");
    expect(output).toContain("--name c \\\n  --network app-network \\\n  c");
  });

  it("ignores a dependency cycle and unknown dependencies", () => {
    const { output } = run(`
services:
  a:
    image: a
    depends_on: [b, ghost]
  b:
    image: b
    depends_on: [a]
`);
    expect(output.indexOf("--name b")).toBeLessThan(output.indexOf("--name a"));
  });
});

describe("Compose → docker run: variables, merge keys and limits", () => {
  it("keeps variables for the shell and escapes the literal dollars", () => {
    const { output } = run(`
services:
  a:
    image: a
    environment:
      HOST: \${HOST}
      PRICE: $$5
      BOTH: \${HOST}-$$5
`);
    expect(output).toContain('-e "HOST=${HOST}"');
    expect(output).toContain("-e 'PRICE=$5'");
    expect(output).toContain('-e "BOTH=${HOST}-\\$5"');
  });

  it("reads merge keys", () => {
    const { output } = run(`
x-base: &base
  restart: always
services:
  a:
    <<: *base
    image: a
`);
    expect(output).toContain("--restart always");
  });

  it("writes the build target, arguments and Dockerfile paths", () => {
    const { output } = run(`
services:
  a:
    image: me/a:1
    build: { context: ./a/, dockerfile: ./docker/Dockerfile, target: prod, args: { V: 1 } }
  b:
    build: { context: ., dockerfile: b.Dockerfile }
  c:
    build: { context: "https://github.com/x/y.git", dockerfile: c.Dockerfile }
  d:
    build: { context: ./d, dockerfile: /abs/Dockerfile }
`);
    expect(output).toContain("docker build -t me/a:1 -f ./a/docker/Dockerfile --target prod --build-arg V=1 ./a/");
    expect(output).toContain("docker build -t b -f b.Dockerfile .");
    expect(output).toContain("-f c.Dockerfile https://github.com/x/y.git");
    expect(output).toContain("-f /abs/Dockerfile ./d");
  });

  it("writes the cgroup, memory and namespace options", () => {
    const { output, ignored } = run(`
services:
  a:
    image: a
    cgroup_parent: p
    oom_kill_disable: true
    memswap_limit: 1g
    cpuset: 0-1
    group_add: [audio, video]
    blkio_config: { weight: 300, weight_device: [] }
    deploy: { resources: { limits: { pids: 50 } } }
    command: sh -c "echo hi"
  b:
    image: b
    command: echo "unclosed
    blkio_config: {}
`);
    for (const flag of [
      "--cgroup-parent p",
      "--oom-kill-disable",
      "--memory-swap 1g",
      "--cpuset-cpus 0-1",
      "--group-add audio",
      "--group-add video",
      "--blkio-weight 300",
      "--pids-limit 50",
    ])
      expect(output).toContain(`  ${flag} \\\n`);
    expect(output).toContain("a sh -c 'echo hi'");
    expect(ignored).toEqual(["blkio_config.weight_device"]);
  });
});
