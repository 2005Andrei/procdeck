import { readdirSync, readFileSync, readlinkSync, statSync } from "node:fs";
import { homedir, hostname, cpus } from "node:os";
import { basename, join } from "node:path";

const HOME = homedir();
const MY_UID = process.getuid?.() ?? -1;
const CLK = 100;
const PAGE = 4096;
const NCPU = cpus().length || 1;

const rd = (p: string): string | null => {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return null;
  }
};
export const tilde = (p: string) =>
  p && p.startsWith(HOME) ? "~" + p.slice(HOME.length) : p;
const btime = (() => {
  const m = rd("/proc/stat")?.match(/^btime (\d+)/m);
  return m ? +m[1] : 0;
})();

export interface Proc {
  pid: number;
  ppid: number;
  name: string;
  cmd: string;
  args: string[];
  uid: number;
  state: string;
  threads: number;
  rss: number;
  pss: number | null;
  mem: number;
  cpu: number;
  started: number;
  ticks: number;
  container?: string;
}
export interface Server {
  port: number;
  ports: number[];
  addrs: string[];
  exposed: boolean;
  proto: "tcp";
  pid: number | null;
  name: string;
  kind: string;
  cmd: string;
  cwd: string | null;
  project: string | null;
  mem: number;
  cpu: number;
  children: number;
  title: string | null;
  url: string;
  uid: number | null;
  container?: string;
}
export interface Container {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  project: string | null;
  ports: { host: string; port: number; target: number; proto: string }[];
  cpu: number;
  mem: number;
  memLimit: number;
  pids: number;
  created: number;
}
export interface Tab {
  id: string;
  title: string;
  url: string;
  heap: number | null;
  type: string;
  window?: number;
  active?: boolean;
}
export interface BrowserProc {
  pid: number;
  type: string;
  mem: number;
  cpu: number;
}
export interface Browser {
  pid: number;
  name: string;
  exe: string;
  dataDir: string | null;
  mem: number;
  cpu: number;
  procs: BrowserProc[];
  types: Record<string, { count: number; mem: number }>;
  cdp: number | null;
  tabs: Tab[];
  tabsSource: "cdp" | "session" | null;
  tabsNote: string | null;
}
export interface AppGroup {
  name: string;
  count: number;
  mem: number;
  cpu: number;
  procs: {
    pid: number;
    mem: number;
    cpu: number;
    cmd: string;
    user: boolean;
    container?: string;
  }[];
}
export interface Snapshot {
  t: number;
  host: string;
  ncpu: number;
  system: {
    memTotal: number;
    memAvail: number;
    memUsed: number;
    swapTotal: number;
    swapUsed: number;
    cpu: number;
    load: number[];
    uptime: number;
    procs: number;
  };
  self: { pid: number; rss: number; cpu: number };
  servers: Server[];
  docker: { available: boolean; error: string | null; containers: Container[] };
  browsers: Browser[];
  apps: AppGroup[];
}

const prevTicks = new Map<
  number,
  { ticks: number; t: number; started: number }
>();
const pssCache = new Map<number, { pss: number; t: number; started: number }>();
const PSS_TTL = 8000;
const PSS_BUDGET_MS = 12;

function readPss(pid: number): number | null {
  const s = rd(`/proc/${pid}/smaps_rollup`);
  if (!s) return null;
  const m = s.match(/^Pss:\s+(\d+)/m);
  return m ? +m[1] * 1024 : null;
}

export function scanProcs(): Map<number, Proc> {
  const now = Date.now();
  const out = new Map<number, Proc>();
  let entries: string[] = [];
  try {
    entries = readdirSync("/proc");
  } catch {
    return out;
  }
  for (const d of entries) {
    const c = d.charCodeAt(0);
    if (c < 48 || c > 57) continue;
    const pid = +d;
    const stat = rd(`/proc/${pid}/stat`);
    if (!stat) continue;
    const l = stat.indexOf("("),
      r = stat.lastIndexOf(")");
    const name = stat.slice(l + 1, r);
    const f = stat.slice(r + 2).split(" ");
    const ppid = +f[1];
    if (pid === 2 || ppid === 2) continue;
    const rssPages = +f[21];
    const rawCmd = rd(`/proc/${pid}/cmdline`) ?? "";
    if (!rawCmd && rssPages === 0) continue;
    const args = rawCmd.split("\0");
    if (args[args.length - 1] === "") args.pop();
    if (args.length === 1 && args[0].includes(" -"))
      args.splice(0, 1, ...args[0].split(" "));
    let uid = -1;
    try {
      uid = statSync(`/proc/${pid}`).uid;
    } catch {}
    const ticks = +f[11] + +f[12];
    const started = btime * 1000 + (+f[19] / CLK) * 1000;
    const prev = prevTicks.get(pid);
    let cpu = 0;
    if (prev && prev.started === started && now > prev.t)
      cpu = ((ticks - prev.ticks) / CLK / ((now - prev.t) / 1000)) * 100;
    prevTicks.set(pid, { ticks, t: now, started });
    const cg = rd(`/proc/${pid}/cgroup`);
    const cm = cg?.match(/(?:docker[-/]|libpod-|containerd[-/])([0-9a-f]{64})/);
    const rss = rssPages * PAGE;
    const pc = pssCache.get(pid);
    const pss = pc && pc.started === started ? pc.pss : null;
    out.set(pid, {
      pid,
      ppid,
      name,
      args,
      cmd: args.join(" ") || `[${name}]`,
      uid,
      state: f[0],
      threads: +f[17],
      rss,
      pss,
      mem: pss ?? rss,
      cpu: Math.max(0, cpu),
      started,
      ticks,
      container: cm ? cm[1].slice(0, 12) : undefined,
    });
  }
  for (const pid of prevTicks.keys()) if (!out.has(pid)) prevTicks.delete(pid);
  for (const pid of pssCache.keys()) if (!out.has(pid)) pssCache.delete(pid);
  refreshPss(out, now);
  return out;
}

function refreshPss(procs: Map<number, Proc>, now: number) {
  const cands: Proc[] = [];
  for (const p of procs.values()) {
    if (p.uid !== MY_UID && MY_UID !== 0) continue;
    const c = pssCache.get(p.pid);
    if (!c || c.started !== p.started || now - c.t > PSS_TTL) cands.push(p);
  }
  cands.sort((a, b) => {
    const ca = pssCache.get(a.pid),
      cb = pssCache.get(b.pid);
    if (!ca !== !cb) return ca ? 1 : -1;
    return b.rss - a.rss;
  });
  const t0 = performance.now();
  for (const p of cands) {
    if (performance.now() - t0 > PSS_BUDGET_MS) break;
    const pss = readPss(p.pid);
    if (pss == null) continue;
    pssCache.set(p.pid, { pss, t: now, started: p.started });
    p.pss = pss;
    p.mem = pss;
  }
}

let prevCpu: { busy: number; total: number } | null = null;
function system(procCount: number) {
  const mi: Record<string, number> = {};
  for (const line of (rd("/proc/meminfo") ?? "").split("\n")) {
    const m = line.match(/^(\w+):\s+(\d+)/);
    if (m) mi[m[1]] = +m[2] * 1024;
  }
  const cl = (rd("/proc/stat") ?? "")
    .split("\n")[0]
    .trim()
    .split(/\s+/)
    .slice(1)
    .map(Number);
  const idle = (cl[3] ?? 0) + (cl[4] ?? 0);
  const total = cl.slice(0, 8).reduce((a, b) => a + b, 0);
  const busy = total - idle;
  let cpu = 0;
  if (prevCpu && total > prevCpu.total)
    cpu = ((busy - prevCpu.busy) / (total - prevCpu.total)) * 100;
  prevCpu = { busy, total };
  const load = (rd("/proc/loadavg") ?? "0 0 0")
    .split(" ")
    .slice(0, 3)
    .map(Number);
  const uptime = parseFloat(rd("/proc/uptime") ?? "0");
  return {
    memTotal: mi.MemTotal ?? 0,
    memAvail: mi.MemAvailable ?? 0,
    memUsed: (mi.MemTotal ?? 0) - (mi.MemAvailable ?? 0),
    swapTotal: mi.SwapTotal ?? 0,
    swapUsed: (mi.SwapTotal ?? 0) - (mi.SwapFree ?? 0),
    cpu,
    load,
    uptime,
    procs: procCount,
  };
}

function hexIp4(h: string) {
  return [6, 4, 2, 0].map((i) => parseInt(h.slice(i, i + 2), 16)).join(".");
}
function hexIp6(h: string) {
  const b: number[] = [];
  for (let w = 0; w < 4; w++)
    for (let i = 3; i >= 0; i--)
      b.push(parseInt(h.slice(w * 8 + i * 2, w * 8 + i * 2 + 2), 16));
  if (b.every((x) => x === 0)) return "::";
  if (b.slice(0, 15).every((x) => x === 0) && b[15] === 1) return "::1";
  if (b.slice(0, 10).every((x) => x === 0) && b[10] === 255 && b[11] === 255)
    return b.slice(12).join(".");
  const g: string[] = [];
  for (let i = 0; i < 16; i += 2) g.push(((b[i] << 8) | b[i + 1]).toString(16));
  return g.join(":").replace(/(^|:)0(:0)+(:|$)/, "::");
}
function listening(): { inode: number; port: number; addr: string }[] {
  const out: { inode: number; port: number; addr: string }[] = [];
  for (const [file, v6] of [
    ["/proc/net/tcp", false],
    ["/proc/net/tcp6", true],
  ] as const) {
    const s = rd(file);
    if (!s) continue;
    const lines = s.split("\n");
    for (let i = 1; i < lines.length; i++) {
      const f = lines[i].trim().split(/\s+/);
      if (f.length < 10 || f[3] !== "0A") continue;
      const [ah, ph] = f[1].split(":");
      out.push({
        inode: +f[9],
        port: parseInt(ph, 16),
        addr: v6 ? hexIp6(ah) : hexIp4(ah),
      });
    }
  }
  return out;
}

const inodeOwner = new Map<number, number>();
const triedInodes = new Set<number>();
function resolveInodes(inodes: number[], procs: Map<number, Proc>) {
  const live = new Set(inodes);
  for (const i of inodeOwner.keys()) if (!live.has(i)) inodeOwner.delete(i);
  for (const i of triedInodes) if (!live.has(i)) triedInodes.delete(i);
  const want = new Set<number>();
  for (const i of inodes) {
    const o = inodeOwner.get(i);
    if (o && procs.has(o)) continue;
    if (triedInodes.has(i)) continue;
    want.add(i);
  }
  if (!want.size) return;
  for (const i of want) triedInodes.add(i);
  const pids = [...procs.values()]
    .filter((p) => p.uid === MY_UID || MY_UID === 0)
    .map((p) => p.pid)
    .sort((a, b) => b - a);
  for (const pid of pids) {
    let fds: string[];
    try {
      fds = readdirSync(`/proc/${pid}/fd`);
    } catch {
      continue;
    }
    for (const fd of fds) {
      let l: string;
      try {
        l = readlinkSync(`/proc/${pid}/fd/${fd}`);
      } catch {
        continue;
      }
      if (l.charCodeAt(0) !== 115 || !l.startsWith("socket:[")) continue;
      const ino = +l.slice(8, -1);
      if (want.has(ino)) {
        inodeOwner.set(ino, pid);
        triedInodes.delete(ino);
        want.delete(ino);
        if (!want.size) return;
      }
    }
  }
}

const KIND_RULES: [RegExp, string][] = [
  [/\bvite(\.js)?\b|\/vite\//, "vite"],
  [/\bnext([- ]server|\/dist|\s+(dev|start))/, "next"],
  [/\bastro\b/, "astro"],
  [/\bnuxt/, "nuxt"],
  [/svelte-?kit/, "sveltekit"],
  [/webpack/, "webpack"],
  [/\bremix\b/, "remix"],
  [/storybook/, "storybook"],
  [/\bparcel\b/, "parcel"],
  [/\bwrangler\b/, "wrangler"],
  [/\bexpo\b/, "expo"],
  [/uvicorn/, "uvicorn"],
  [/gunicorn/, "gunicorn"],
  [/hypercorn|granian/, "asgi"],
  [/fastapi/, "fastapi"],
  [/\bflask\b/, "flask"],
  [/manage\.py\s+runserver/, "django"],
  [/jupyter/, "jupyter"],
  [/http\.server/, "http.server"],
  [/streamlit/, "streamlit"],
  [/\bollama\b/, "ollama"],
  [/postgres/, "postgres"],
  [/redis-server/, "redis"],
  [/mysqld|mariadbd/, "mysql"],
  [/\bmongod\b/, "mongo"],
  [/docker-proxy/, "docker"],
  [/rails|puma/, "rails"],
  [/php(-fpm)?\b.*-S\s/, "php"],
  [/MATLAB|MathWorks/, "matlab"],
  [/\bclaude\b/, "claude"],
  [/code-server|vscode|\/code\b/, "vscode"],
];
const NAME_KINDS = [
  "bun",
  "deno",
  "node",
  "python",
  "ruby",
  "php",
  "java",
  "go",
  "cargo",
  "nginx",
  "caddy",
  "dnsmasq",
  "cupsd",
  "sshd",
  "syncthing",
];
export function classify(name: string, cmd: string): string {
  for (const [re, k] of KIND_RULES) if (re.test(cmd)) return k;
  const n = name.toLowerCase().replace(/-mainthread$/, "");
  for (const k of NAME_KINDS) if (n.startsWith(k)) return k;
  return n.replace(/[^a-z0-9.+-]/g, "") || "?";
}

const titleCache = new Map<
  string,
  { title: string | null; t: number; pending?: boolean }
>();
const NO_PROBE = new Set([
  "postgres",
  "redis",
  "mysql",
  "mongo",
  "dnsmasq",
  "sshd",
  "matlab",
]);
function probeTitle(key: string, host: string, port: number) {
  const c = titleCache.get(key);
  if (c && (c.pending || c.title || Date.now() - c.t < 60_000)) return c.title;
  titleCache.set(key, {
    title: c?.title ?? null,
    t: Date.now(),
    pending: true,
  });
  const h = host.includes(":") ? `[${host}]` : host;
  fetch(`http://${h}:${port}/`, {
    signal: AbortSignal.timeout(600),
    redirect: "follow",
  })
    .then(async (r) => {
      const ct = r.headers.get("content-type") ?? "";
      let title: string | null = null;
      if (ct.includes("html")) {
        const m = (await r.text())
          .slice(0, 65536)
          .match(/<title[^>]*>([^<]{1,200})<\/title>/i);
        title = m
          ? m[1]
              .trim()
              .replace(/&amp;/g, "&")
              .replace(/&#39;|&apos;/g, "'")
              .replace(/&quot;/g, '"') || null
          : null;
      } else {
        r.body?.cancel();
      }
      titleCache.set(key, {
        title: title ?? (r.ok ? "" : null),
        t: Date.now(),
      });
    })
    .catch(() => titleCache.set(key, { title: null, t: Date.now() }));
  return c?.title ?? null;
}

function servers(
  procs: Map<number, Proc>,
  children: Map<number, number[]>,
  selfPort: number,
): Server[] {
  const socks = listening();
  resolveInodes(
    socks.map((s) => s.inode),
    procs,
  );
  const byKey = new Map<string, Server>();
  const serverPids = new Set<number>();
  for (const s of socks) {
    const owner = inodeOwner.get(s.inode);
    if (owner) serverPids.add(owner);
  }
  for (const s of socks) {
    const pid = inodeOwner.get(s.inode) ?? null;
    const key = pid ? `p${pid}` : `port${s.port}`;
    const ex = byKey.get(key);
    if (ex) {
      if (!ex.addrs.includes(s.addr)) ex.addrs.push(s.addr);
      if (!ex.ports.includes(s.port)) ex.ports.push(s.port);
      continue;
    }
    const p = pid ? procs.get(pid) : undefined;
    let cwd: string | null = null;
    if (pid)
      try {
        cwd = readlinkSync(`/proc/${pid}/cwd`);
      } catch {}
    let mem = p?.mem ?? 0,
      cpu = p?.cpu ?? 0,
      nkids = 0;
    if (pid) {
      const stack = [...(children.get(pid) ?? [])];
      while (stack.length) {
        const c = stack.pop()!;
        if (serverPids.has(c)) continue;
        const cp = procs.get(c);
        if (!cp) continue;
        mem += cp.mem;
        cpu += cp.cpu;
        nkids++;
        stack.push(...(children.get(c) ?? []));
      }
    }
    const name = p ? p.name.replace(/-MainThread$/, "") : "unknown";
    const cmd = p?.cmd ?? "";
    const projDir = cwd && cwd !== HOME && cwd !== "/" ? cwd : null;
    byKey.set(key, {
      port: s.port,
      ports: [s.port],
      addrs: [s.addr],
      exposed: false,
      proto: "tcp",
      pid,
      name,
      kind: p ? classify(p.name, cmd) : "system",
      cmd: cmd.slice(0, 400),
      cwd: cwd ? tilde(cwd) : null,
      project: projDir ? basename(projDir) : null,
      mem,
      cpu,
      children: nkids,
      title: null,
      url: `http://localhost:${s.port}`,
      uid: p?.uid ?? null,
      container: p?.container,
    });
  }
  const out = [...byKey.values()];
  for (const s of out) {
    s.ports.sort((a, b) => a - b);
    s.port = s.ports[0];
    s.url = `http://localhost:${s.port}`;
    s.exposed = s.addrs.some((a) => !(a.startsWith("127.") || a === "::1"));
    const loop =
      s.addrs.find((a) => a.startsWith("127.")) ??
      (s.addrs.includes("::1") ? "::1" : "127.0.0.1");
    if (s.addrs.every((a) => a === "::1")) s.url = `http://[::1]:${s.port}`;
    if (s.pid && s.port !== selfPort && !NO_PROBE.has(s.kind))
      s.title = probeTitle(
        `${s.pid}:${s.port}`,
        loop === "::" ? "127.0.0.1" : loop,
        s.port,
      );
  }
  return out.sort((a, b) => a.port - b.port);
}

const DOCKER_SOCK = (() => {
  const h = process.env.DOCKER_HOST;
  if (h?.startsWith("unix://")) return h.slice(7);
  const rootless = `/run/user/${MY_UID}/docker.sock`;
  try {
    statSync(rootless);
    return rootless;
  } catch {}
  return "/var/run/docker.sock";
})();
const prevDockerCpu = new Map<string, { c: number; s: number }>();
let dockerCache: { t: number; v: Snapshot["docker"] } | null = null;
const statsCache = new Map<
  string,
  { t: number; v: Pick<Container, "cpu" | "mem" | "memLimit" | "pids"> }
>();
const STATS_TTL = 4000;

async function dget(path: string, timeout = 1500): Promise<any> {
  const r = await fetch(`http://docker${path}`, {
    unix: DOCKER_SOCK,
    signal: AbortSignal.timeout(timeout),
  } as any);
  if (!r.ok)
    throw new Error(`docker ${r.status}: ${(await r.text()).slice(0, 120)}`);
  return r.json();
}
export async function dockerAction(
  id: string,
  action: "stop" | "start" | "restart" | "pause" | "unpause",
) {
  const r = await fetch(
    `http://docker/containers/${encodeURIComponent(id)}/${action}`,
    {
      method: "POST",
      unix: DOCKER_SOCK,
      signal: AbortSignal.timeout(20000),
    } as any,
  );
  if (!r.ok && r.status !== 304)
    throw new Error(`docker ${r.status}: ${(await r.text()).slice(0, 200)}`);
  dockerCache = null;
  allList = null;
}

let allList: { t: number; v: any[] } | null = null;
const ALL_TTL = 60_000;
let dockerInflight: Promise<Snapshot["docker"]> | null = null;
export async function docker(
  maxAge = 1500,
  stopped = true,
): Promise<Snapshot["docker"]> {
  if (dockerCache && Date.now() - dockerCache.t < maxAge) return dockerCache.v;
  dockerInflight ??= fetchDocker(stopped).finally(() => {
    dockerInflight = null;
  });
  if (dockerCache && maxAge > 0) return dockerCache.v;
  return dockerInflight;
}
async function fetchDocker(stopped: boolean): Promise<Snapshot["docker"]> {
  let v: Snapshot["docker"];
  try {
    const running: any[] = await dget("/containers/json");
    if (stopped && (!allList || Date.now() - allList.t > ALL_TTL))
      allList = {
        t: Date.now(),
        v: await dget("/containers/json?all=1", 5000),
      };
    const ids = new Set(running.map((c) => c.Id));
    const list = [
      ...running,
      ...(allList?.v ?? []).filter(
        (c: any) => !ids.has(c.Id) && c.State !== "running",
      ),
    ];
    const containers: Container[] = await Promise.all(
      list.map(async (c) => {
        const out: Container = {
          id: c.Id.slice(0, 12),
          name: (c.Names?.[0] ?? c.Id).replace(/^\//, ""),
          image: c.Image,
          state: c.State,
          status: c.Status,
          project: c.Labels?.["com.docker.compose.project"] ?? null,
          ports: (c.Ports ?? [])
            .filter((p: any) => p.PublicPort)
            .map((p: any) => ({
              host: p.IP ?? "",
              port: p.PublicPort,
              target: p.PrivatePort,
              proto: p.Type,
            }))
            .filter(
              (p: any, i: number, a: any[]) =>
                a.findIndex((q) => q.port === p.port && q.proto === p.proto) ===
                i,
            ),
          cpu: 0,
          mem: 0,
          memLimit: 0,
          pids: 0,
          created: c.Created * 1000,
        };
        if (c.State !== "running") return out;
        const sc = statsCache.get(c.Id);
        if (sc && Date.now() - sc.t < STATS_TTL)
          return Object.assign(out, sc.v);
        try {
          const s = await dget(
            `/containers/${c.Id}/stats?stream=false&one-shot=true`,
            2500,
          );
          const ms = s.memory_stats ?? {};
          out.mem = Math.max(
            0,
            (ms.usage ?? 0) -
              (ms.stats?.inactive_file ??
                ms.stats?.total_inactive_file ??
                ms.stats?.cache ??
                0),
          );
          out.memLimit = ms.limit ?? 0;
          out.pids = s.pids_stats?.current ?? 0;
          const cc = s.cpu_stats?.cpu_usage?.total_usage ?? 0,
            ss = s.cpu_stats?.system_cpu_usage ?? 0;
          const online = s.cpu_stats?.online_cpus ?? NCPU;
          const pre = s.precpu_stats?.system_cpu_usage
            ? {
                c: s.precpu_stats.cpu_usage.total_usage,
                s: s.precpu_stats.system_cpu_usage,
              }
            : prevDockerCpu.get(c.Id);
          if (pre && ss > pre.s)
            out.cpu = ((cc - pre.c) / (ss - pre.s)) * online * 100;
          prevDockerCpu.set(c.Id, { c: cc, s: ss });
          statsCache.set(c.Id, {
            t: Date.now(),
            v: {
              cpu: out.cpu,
              mem: out.mem,
              memLimit: out.memLimit,
              pids: out.pids,
            },
          });
        } catch {}
        return out;
      }),
    );
    v = { available: true, error: null, containers };
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    v = {
      available: false,
      error: /ENOENT|No such file|FailedToOpenSocket|Unable to connect/i.test(
        msg,
      )
        ? "Docker is not running"
        : /EACCES|permission/i.test(msg)
          ? "No permission for the Docker socket (add yourself to the docker group)"
          : msg,
      containers: [],
    };
  }
  dockerCache = { t: Date.now(), v };
  return v;
}

const BROWSERS: {
  re: RegExp;
  name: string;
  dir?: string;
  family: "chromium" | "firefox";
}[] = [
  {
    re: /helium/i,
    name: "Helium",
    dir: ".config/net.imput.helium",
    family: "chromium",
  },
  {
    re: /brave/i,
    name: "Brave",
    dir: ".config/BraveSoftware/Brave-Browser",
    family: "chromium",
  },
  {
    re: /vivaldi/i,
    name: "Vivaldi",
    dir: ".config/vivaldi",
    family: "chromium",
  },
  {
    re: /msedge|microsoft-edge/i,
    name: "Edge",
    dir: ".config/microsoft-edge",
    family: "chromium",
  },
  {
    re: /thorium/i,
    name: "Thorium",
    dir: ".config/thorium",
    family: "chromium",
  },
  {
    re: /chromium/i,
    name: "Chromium",
    dir: ".config/chromium",
    family: "chromium",
  },
  {
    re: /chrome/i,
    name: "Chrome",
    dir: ".config/google-chrome",
    family: "chromium",
  },
  { re: /zen(-bin)?$/i, name: "Zen", family: "firefox" },
  { re: /librewolf/i, name: "LibreWolf", family: "firefox" },
  { re: /firefox/i, name: "Firefox", family: "firefox" },
];
const EXCLUDE_BROWSER = /crashpad|chrome_sandbox|chromedriver|nacl_helper/;

function chromiumType(args: string[]): string {
  const t = args.find((a) => a.startsWith("--type="))?.slice(7);
  if (!t) return "browser";
  if (t === "renderer")
    return args.includes("--extension-process") ? "extension" : "renderer";
  if (t === "gpu-process") return "gpu";
  if (t === "utility") {
    const s =
      args.find((a) => a.startsWith("--utility-sub-type="))?.slice(19) ?? "";
    return "utility:" + (s.split(".")[0] || "other");
  }
  return t;
}
function firefoxType(p: Proc): string {
  if (!p.args.includes("-contentproc")) return "browser";
  const last = p.args[p.args.length - 1];
  if (last === "tab")
    return p.name.startsWith("WebExt") ? "extension" : "renderer";
  if (last === "gpu") return "gpu";
  return "utility:" + last;
}

const sessCache = new Map<string, { mtime: number; tabs: Tab[] }>();
function sessionTabs(dataDir: string, since: number): Tab[] | null {
  let profiles: string[] = [];
  try {
    profiles = readdirSync(dataDir).filter(
      (d) => d === "Default" || d.startsWith("Profile "),
    );
  } catch {
    return null;
  }
  const all: Tab[] = [];
  let found = false;
  for (const prof of profiles) {
    const sd = join(dataDir, prof, "Sessions");
    let best: { f: string; m: number } | null = null;
    try {
      for (const f of readdirSync(sd)) {
        if (!f.startsWith("Session_")) continue;
        const st = statSync(join(sd, f));
        if (st.size > 0 && (!best || st.mtimeMs > best.m))
          best = { f: join(sd, f), m: st.mtimeMs };
      }
    } catch {
      continue;
    }
    if (!best || best.m < since - 60_000) continue;
    found = true;
    const c = sessCache.get(best.f);
    if (c && c.mtime === best.m) {
      all.push(...c.tabs);
      continue;
    }
    const tabs = parseSNSS(best.f).map((t) => ({
      ...t,
      id: `${prof}:${t.id}`,
    }));
    sessCache.clear();
    sessCache.set(best.f, { mtime: best.m, tabs });
    all.push(...tabs);
  }
  return found ? all : null;
}
function parseSNSS(file: string): Tab[] {
  let b: Buffer;
  try {
    b = readFileSync(file);
  } catch {
    return [];
  }
  if (b.length < 8 || b.toString("latin1", 0, 4) !== "SNSS") return [];
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const nav = new Map<number, Map<number, { url: string; title: string }>>();
  const sel = new Map<number, number>(),
    tabWin = new Map<number, number>(),
    tabIdx = new Map<number, number>();
  const closed = new Set<number>(),
    winClosed = new Set<number>(),
    activeIdx = new Map<number, number>();
  let o = 8;
  while (o + 2 <= b.length) {
    const size = dv.getUint16(o, true);
    o += 2;
    if (size < 1 || o + size > b.length) break;
    const id = b[o],
      p = o + 1,
      end = o + size;
    o = end;
    try {
      switch (id) {
        case 0:
          tabWin.set(dv.getInt32(p + 4, true), dv.getInt32(p, true));
          break; // SetTabWindow(window, tab)
        case 2:
          tabIdx.set(dv.getInt32(p, true), dv.getInt32(p + 4, true));
          break; // SetTabIndexInWindow
        case 6: {
          // UpdateTabNavigation (pickle)
          let q = p + 4;
          const tab = dv.getInt32(q, true);
          q += 4;
          const idx = dv.getInt32(q, true);
          q += 4;
          const ul = dv.getInt32(q, true);
          q += 4;
          if (ul < 0 || q + ul > end) break;
          const url = b.toString("utf8", q, q + ul);
          q += (ul + 3) & ~3;
          const tl = dv.getInt32(q, true);
          q += 4;
          const title =
            tl > 0 && q + tl * 2 <= end
              ? b.toString("utf16le", q, q + tl * 2)
              : "";
          if (!nav.has(tab)) nav.set(tab, new Map());
          nav.get(tab)!.set(idx, { url, title });
          break;
        }
        case 7:
          sel.set(dv.getInt32(p, true), dv.getInt32(p + 4, true));
          break;
        case 8:
          activeIdx.set(dv.getInt32(p, true), dv.getInt32(p + 4, true));
          break; // SetSelectedTabInIndex(window, index)
        case 16:
          closed.add(dv.getInt32(p, true));
          break;
        case 17:
          winClosed.add(dv.getInt32(p, true));
          break;
      }
    } catch {}
  }
  const tabs: Tab[] = [];
  for (const [tab, navs] of nav) {
    if (closed.has(tab)) continue;
    const w = tabWin.get(tab);
    if (w != null && winClosed.has(w)) continue;
    const e = navs.get(sel.get(tab) ?? Math.max(...navs.keys()));
    if (!e) continue;
    tabs.push({
      id: String(tab),
      title: e.title || e.url,
      url: e.url,
      heap: null,
      type: "page",
      window: w,
      active: w != null && activeIdx.get(w) === tabIdx.get(tab),
    });
  }
  return tabs.sort(
    (a, b) =>
      (a.window ?? 0) - (b.window ?? 0) ||
      (tabIdx.get(+a.id) ?? 0) - (tabIdx.get(+b.id) ?? 0),
  );
}

const cdpCache = new Map<number, { t: number; tabs: Tab[] | null }>();
async function cdpTabs(port: number): Promise<Tab[] | null> {
  const c = cdpCache.get(port);
  if (c && Date.now() - c.t < 4000) return c.tabs;
  let tabs: Tab[] | null = null;
  try {
    const ver: any = await (
      await fetch(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(500),
      })
    ).json();
    const list: any[] = await (
      await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(800),
      })
    ).json();
    const pages = list.filter((t) => t.type === "page" || t.type === "app");
    const heap = await cdpHeap(
      ver.webSocketDebuggerUrl,
      pages.map((p) => p.id),
    );
    tabs = pages.map((p) => ({
      id: p.id,
      title: p.title || p.url,
      url: p.url,
      heap: heap.get(p.id) ?? null,
      type: p.type,
    }));
  } catch {
    tabs = null;
  }
  cdpCache.set(port, { t: Date.now(), tabs });
  return tabs;
}
function cdpHeap(ws: string, ids: string[]): Promise<Map<string, number>> {
  return new Promise((resolve) => {
    const out = new Map<string, number>();
    if (!ws || !ids.length) return resolve(out);
    const sock = new WebSocket(ws);
    const pending = new Map<number, (m: any) => void>();
    let seq = 0,
      finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        sock.close();
      } catch {}
      resolve(out);
    };
    const timer = setTimeout(finish, 1500);
    const send = (method: string, params: any = {}, sessionId?: string) =>
      new Promise<any>((r) => {
        const id = ++seq;
        pending.set(id, r);
        sock.send(
          JSON.stringify({
            id,
            method,
            params,
            ...(sessionId ? { sessionId } : {}),
          }),
        );
      });
    sock.onmessage = (e) => {
      try {
        const m = JSON.parse(String(e.data));
        const r = pending.get(m.id);
        if (r) {
          pending.delete(m.id);
          r(m);
        }
      } catch {}
    };
    sock.onerror = finish;
    sock.onclose = finish;
    sock.onopen = async () => {
      await Promise.all(
        ids.map(async (targetId) => {
          const a = await send("Target.attachToTarget", {
            targetId,
            flatten: true,
          });
          const sid = a.result?.sessionId;
          if (!sid) return;
          const h = await send("Runtime.getHeapUsage", {}, sid);
          if (h.result) out.set(targetId, h.result.usedSize);
          send("Target.detachFromTarget", { sessionId: sid });
        }),
      );
      finish();
    };
  });
}
export async function cdpCommand(
  port: number,
  action: "close" | "activate",
  id: string,
) {
  const r = await fetch(
    `http://127.0.0.1:${port}/json/${action}/${encodeURIComponent(id)}`,
    { method: "PUT", signal: AbortSignal.timeout(1500) },
  );
  if (!r.ok) throw new Error(`devtools ${r.status}`);
  cdpCache.delete(port);
}

function cdpPortFor(
  main: Proc,
  dataDir: string | null,
  ports: Server[],
): number | null {
  const a = main.args.find((x) => x.startsWith("--remote-debugging-port="));
  if (a && +a.slice(24) > 0) return +a.slice(24);
  if (dataDir) {
    const f = rd(join(dataDir, "DevToolsActivePort"));
    if (f && +f.split("\n")[0] > 0) return +f.split("\n")[0];
  }
  return ports.find((s) => s.pid === main.pid)?.port ?? null;
}

async function browsers(
  procs: Map<number, Proc>,
  children: Map<number, number[]>,
  ports: Server[],
  claimed: Set<number>,
): Promise<Browser[]> {
  const out: Browser[] = [];
  for (const p of procs.values()) {
    if (EXCLUDE_BROWSER.test(p.name)) continue;
    const def = BROWSERS.find(
      (b) => b.re.test(p.name) || b.re.test(basename(p.args[0] ?? "")),
    );
    if (!def) continue;
    const isMain =
      def.family === "chromium"
        ? !p.args.some((a) => a.startsWith("--type="))
        : !p.args.includes("-contentproc");
    if (!isMain) continue;
    const parent = procs.get(p.ppid);
    if (
      parent &&
      def.re.test(parent.name) &&
      !EXCLUDE_BROWSER.test(parent.name)
    )
      continue;
    let exe = p.args[0] ?? p.name;
    try {
      exe = readlinkSync(`/proc/${p.pid}/exe`);
    } catch {}
    const udd = p.args.find((a) => a.startsWith("--user-data-dir="))?.slice(16);
    const dataDir = udd
      ? udd.replace(/^~/, HOME)
      : def.dir
        ? join(HOME, def.dir)
        : null;
    const b: Browser = {
      pid: p.pid,
      name: def.name,
      exe,
      dataDir: dataDir ? tilde(dataDir) : null,
      mem: 0,
      cpu: 0,
      procs: [],
      types: {},
      cdp: null,
      tabs: [],
      tabsSource: null,
      tabsNote: null,
    };
    const stack = [p.pid];
    while (stack.length) {
      const pid = stack.pop()!;
      const q = procs.get(pid);
      if (!q) continue;
      claimed.add(pid);
      const type =
        def.family === "chromium" ? chromiumType(q.args) : firefoxType(q);
      b.procs.push({ pid, type, mem: q.mem, cpu: q.cpu });
      b.mem += q.mem;
      b.cpu += q.cpu;
      const tk = type.split(":")[0];
      (b.types[tk] ??= { count: 0, mem: 0 }).count++;
      b.types[tk].mem += q.mem;
      stack.push(...(children.get(pid) ?? []));
    }
    for (const q of procs.values()) {
      if (
        claimed.has(q.pid) ||
        !/crashpad/.test(q.name) ||
        !q.args[0]?.startsWith(exe.replace(/\/[^/]+$/, "/"))
      )
        continue;
      claimed.add(q.pid);
      b.procs.push({ pid: q.pid, type: "crashpad", mem: q.mem, cpu: q.cpu });
      b.mem += q.mem;
      b.cpu += q.cpu;
      (b.types.crashpad ??= { count: 0, mem: 0 }).count++;
      b.types.crashpad.mem += q.mem;
    }
    b.procs.sort((x, y) => y.mem - x.mem);
    if (def.family === "chromium") {
      b.cdp = cdpPortFor(p, dataDir, ports);
      const t = b.cdp ? await cdpTabs(b.cdp) : null;
      if (t) {
        b.tabs = t;
        b.tabsSource = "cdp";
      } else {
        const st = dataDir ? sessionTabs(dataDir, p.started) : null;
        if (st) {
          b.tabs = st;
          b.tabsSource = "session";
          b.tabsNote =
            "Titles from the session file. Turn on the DevTools port for live per-tab memory.";
        } else
          b.tabsNote =
            "No tab info: no DevTools port and no readable session file.";
        if (b.cdp && !t) b.cdp = null;
      }
    } else b.tabsNote = "Firefox tab listing is not implemented yet.";
    out.push(b);
  }
  return out.sort((a, b) => b.mem - a.mem);
}

const normName = (n: string) =>
  n
    .replace(/-MainThread$|^\.|-wrapped$|\.bin$/g, "")
    .replace(/^(python|ruby|node)[\d.]+$/, "$1");
function apps(procs: Map<number, Proc>, claimed: Set<number>): AppGroup[] {
  const g = new Map<string, AppGroup>();
  for (const p of procs.values()) {
    if (claimed.has(p.pid)) continue;
    const name = normName(p.name);
    const a = g.get(name) ?? { name, count: 0, mem: 0, cpu: 0, procs: [] };
    a.count++;
    a.mem += p.mem;
    a.cpu += p.cpu;
    a.procs.push({
      pid: p.pid,
      mem: p.mem,
      cpu: p.cpu,
      cmd: tilde(p.cmd).slice(0, 300),
      user: p.uid === MY_UID,
      container: p.container,
    });
    g.set(name, a);
  }
  const out = [...g.values()].sort((a, b) => b.mem - a.mem);
  for (const a of out) {
    a.procs.sort((x, y) => y.mem - x.mem);
    a.procs = a.procs.slice(0, 40);
  }
  return out;
}

const NO_DOCKER: Snapshot["docker"] = {
  available: false,
  error: "skipped",
  containers: [],
};
export async function snapshot(
  opts: { selfPort?: number; docker?: boolean; stopped?: boolean } = {},
): Promise<Snapshot> {
  const procs = scanProcs();
  const children = new Map<number, number[]>();
  for (const p of procs.values()) {
    const c = children.get(p.ppid);
    if (c) c.push(p.pid);
    else children.set(p.ppid, [p.pid]);
  }
  const srv = servers(procs, children, opts.selfPort ?? -1);
  const claimed = new Set<number>();
  const [dk, br] = await Promise.all([
    opts.docker === false ? NO_DOCKER : docker(1500, opts.stopped ?? true),
    browsers(procs, children, srv, claimed),
  ]);
  const me = procs.get(process.pid);
  const selfRss =
    +(rd("/proc/self/status")?.match(/VmRSS:\s+(\d+)/)?.[1] ?? 0) * 1024;
  return {
    t: Date.now(),
    host: hostname(),
    ncpu: NCPU,
    system: system(procs.size),
    self: { pid: process.pid, rss: selfRss, cpu: me?.cpu ?? 0 },
    servers: srv,
    docker: dk,
    browsers: br,
    apps: apps(procs, claimed),
  };
}

export function killPid(
  pid: number,
  signal: "SIGTERM" | "SIGKILL" = "SIGTERM",
) {
  if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid)
    throw new Error("refusing to signal that pid");
  process.kill(pid, signal);
}
