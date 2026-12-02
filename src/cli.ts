import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import {
  snapshot,
  killPid,
  docker,
  dockerAction,
  type Snapshot,
} from "./collect.ts";

const VERSION = "0.1.0";
const PORT = Number(process.env.PROCDECK_PORT ?? 7878);
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("-")));
const pos = argv.filter((a) => !a.startsWith("-"));
const opt = (name: string, def?: string) => {
  const i = argv.findIndex((a) => a === name || a.startsWith(name + "="));
  if (i < 0) return def;
  return argv[i].includes("=") ? argv[i].split("=")[1] : argv[i + 1];
};
const JSON_OUT = flags.has("--json");

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const sgr = (c: string) => (s: unknown) =>
  color ? `\x1b[${c}m${s}\x1b[0m` : String(s);
const c = {
  dim: sgr("2"),
  b: sgr("1"),
  vi: sgr("38;5;141"),
  cy: sgr("38;5;80"),
  gr: sgr("38;5;78"),
  am: sgr("38;5;221"),
  rd: sgr("38;5;203"),
  pk: sgr("38;5;212"),
  gy: sgr("38;5;244"),
};
const vis = (s: string) => s.replace(/\x1b\[[\d;]*m/g, "").length;
const pad = (s: string, w: number, right = false) => {
  const v = vis(s);
  if (v > w) {
    const plain = s.replace(/\x1b\[[\d;]*m/g, "");
    s = plain.slice(0, Math.max(0, w - 1)) + "…";
  }
  const fill = " ".repeat(Math.max(0, w - vis(s)));
  return right ? fill + s : s + fill;
};
const fmtB = (b: number) => {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(4, Math.floor(Math.log(b) / Math.log(1024)));
  const v = b / 1024 ** i;
  return (v >= 100 || i < 2 ? v.toFixed(0) : v.toFixed(1)) + " " + u[i];
};
const fmtCpu = (x: number) =>
  x < 0.05 ? "0%" : x < 10 ? x.toFixed(1) + "%" : x.toFixed(0) + "%";
const meter = (frac: number, w = 12) => {
  const n = Math.max(0, Math.min(w, Math.round(frac * w)));
  return c.vi("━".repeat(n)) + c.dim("━".repeat(w - n));
};
const cols = () => process.stdout.columns || 120;
function table(rows: string[][], widths: number[], right: boolean[] = []) {
  const fixed = widths.slice(0, -1).reduce((a, b) => a + b + 2, 0);
  const w = [
    ...widths.slice(0, -1),
    Math.max(widths.at(-1)!, cols() - fixed - 2),
  ];
  for (const r of rows)
    console.log(
      "  " +
        r
          .map((x, i) => pad(x, w[i], right[i]))
          .join("  ")
          .trimEnd(),
    );
}
const h = (title: string, extra = "") =>
  console.log(`\n${c.b(title)} ${c.gy(extra)}`);

async function snap(withDocker = false): Promise<Snapshot> {
  const o = { docker: withDocker, stopped: false };
  await snapshot(o);
  await Bun.sleep(350);
  return snapshot(o);
}

function printServers(S: Snapshot, all = false) {
  const list = S.servers.filter((s) => all || s.pid);
  h(
    "Listening servers",
    `${list.length}${all ? "" : ` · ${S.servers.length - list.length} hidden (use --all)`}`,
  );
  if (!list.length) return console.log(c.dim("  nothing listening"));
  table(
    [
      [
        c.gy("PORT"),
        c.gy("KIND"),
        c.gy("PID"),
        c.gy("MEM"),
        c.gy("CPU"),
        c.gy("PROJECT / TITLE"),
      ],
    ],
    [14, 10, 8, 9, 6, 30],
    [false, false, true, true, true],
  );
  for (const s of list) {
    const port = s.ports.map((p) => ":" + p).join(" ");
    const where =
      [s.title, s.project ?? s.cwd].filter(Boolean).join(c.gy(" · ")) ||
      c.gy(s.cmd.slice(0, 80));
    table(
      [
        [
          c.cy(port) + (s.exposed ? c.am(" ⚠") : ""),
          s.kind,
          s.pid ? String(s.pid) : c.gy("—"),
          s.pid ? fmtB(s.mem) : c.gy("—"),
          s.pid ? fmtCpu(s.cpu) : "",
          where,
        ],
      ],
      [14, 10, 8, 9, 6, 30],
      [false, false, true, true, true],
    );
  }
  if (list.some((s) => s.exposed))
    console.log(
      c.gy(
        `  ${c.am("⚠")} = bound to a non-loopback address (reachable from your network)`,
      ),
    );
}
function printDocker(D: Snapshot["docker"], all = false) {
  if (!D.available) {
    h("Docker");
    return console.log(c.dim("  " + D.error));
  }
  const run = D.containers.filter((x) => x.state === "running");
  const stopped = D.containers.length - run.length;
  h(
    "Docker",
    `${run.length} running${all ? ` · ${D.containers.length} total` : stopped ? ` · ${stopped} stopped hidden (use --all)` : ""}`,
  );
  if (!D.containers.length) return console.log(c.dim("  no containers"));
  if (!all && !run.length) return console.log(c.dim("  nothing running"));
  table(
    [
      [
        c.gy("NAME"),
        c.gy("STATE"),
        c.gy("CPU"),
        c.gy("MEM"),
        c.gy("PORTS"),
        c.gy("IMAGE"),
      ],
    ],
    [28, 9, 6, 9, 16, 20],
    [false, false, true, true],
  );
  for (const x of D.containers
    .filter((x) => all || x.state === "running")
    .sort(
      (a, b) =>
        (b.state === "running" ? 1 : 0) - (a.state === "running" ? 1 : 0),
    )) {
    const on = x.state === "running";
    table(
      [
        [
          (on ? c.gr("● ") : c.gy("○ ")) +
            (x.project ? c.gy(x.project + "/") : "") +
            x.name.replace(x.project + "-", ""),
          on ? c.gr(x.state) : c.gy(x.state),
          on ? fmtCpu(x.cpu) : "",
          on ? fmtB(x.mem) : "",
          x.ports.map((p) => ":" + p.port).join(" "),
          c.gy(x.image),
        ],
      ],
      [28, 9, 6, 9, 16, 20],
      [false, false, true, true],
    );
  }
}
function printBrowsers(S: Snapshot, tabs = false) {
  h("Browsers", S.browsers.length ? "" : "none running");
  for (const b of S.browsers) {
    console.log(
      `  ${c.b(b.name)} ${c.gy(`pid ${b.pid}`)}  ${c.pk(fmtB(b.mem))} ${c.gy("PSS")}  ${fmtCpu(b.cpu)} cpu  ${b.procs.length} procs  ${b.tabs.length || "?"} tabs ${c.gy(`(${b.tabsSource ?? "no tab source"})`)}`,
    );
    const types = Object.entries(b.types).sort((x, y) => y[1].mem - x[1].mem);
    console.log(
      "    " +
        types
          .map(
            ([k, v]) =>
              `${c.gy(k)}${v.count > 1 ? c.gy("×" + v.count) : ""} ${fmtB(v.mem)}`,
          )
          .join(c.gy("  ·  ")),
    );
    if (!tabs) continue;
    if (b.tabsNote)
      console.log(
        c.gy(
          `    ⓘ ${b.tabsNote}${b.tabsSource !== "cdp" ? "  →  procdeck tabs enable" : ""}`,
        ),
      );
    const heap = b.tabsSource === "cdp";
    for (const t of b.tabs) {
      let d = t.url;
      try {
        d = new URL(t.url).hostname.replace(/^www\./, "");
      } catch {}
      table(
        [
          [
            heap
              ? t.heap != null
                ? fmtB(t.heap)
                : c.gy("asleep")
              : t.active
                ? c.gr("●")
                : c.gy("·"),
            t.title,
            c.gy(d),
          ],
        ],
        [heap ? 9 : 1, Math.min(70, cols() - 40), 24],
        [true],
      );
    }
  }
}
function printApps(S: Snapshot, n: number, by: "mem" | "cpu") {
  const apps = [...S.apps].sort((a, b) => b[by] - a[by]).slice(0, n);
  h("Top apps", `by ${by}, browsers excluded`);
  const max = Math.max(...apps.map((a) => a.mem), 1);
  table(
    [[c.gy("APP"), c.gy("N"), c.gy("CPU"), c.gy("MEM"), ""]],
    [22, 4, 7, 9, 12],
    [false, true, true, true],
  );
  for (const a of apps)
    table(
      [
        [
          a.name,
          String(a.count),
          fmtCpu(a.cpu),
          fmtB(a.mem),
          meter(a.mem / max),
        ],
      ],
      [22, 4, 7, 9, 12],
      [false, true, true, true],
    );
}
function printSystem(S: Snapshot) {
  const s = S.system;
  console.log(
    `${c.vi("▍")}${c.b("procdeck")} ${c.gy(`${S.host} · ${S.ncpu} cores`)}`,
  );
  console.log(
    `  mem  ${meter(s.memUsed / s.memTotal, 20)} ${fmtB(s.memUsed)} / ${fmtB(s.memTotal)}   cpu ${fmtCpu(s.cpu)}  load ${s.load.join(" ")}   swap ${fmtB(s.swapUsed)}`,
  );
}

const sh = (cmd: string[]) =>
  Bun.spawnSync(cmd, { stdout: "inherit", stderr: "inherit" }).exitCode ?? 1;
const uiUrl = `http://localhost:${PORT}`;
async function serverUp() {
  try {
    return (
      await fetch(`http://127.0.0.1:${PORT}/api/health`, {
        signal: AbortSignal.timeout(400),
      })
    ).ok;
  } catch {
    return false;
  }
}

function flagsFile() {
  const xdg = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
  return join(xdg, opt("--flags-file") ?? "helium-browser-flags.conf");
}
function tabsToggle(enable: boolean) {
  const f = flagsFile();
  const port = opt("--port", "9222");
  const lines = existsSync(f) ? readFileSync(f, "utf8").split("\n") : [];
  const kept = lines.filter(
    (l) =>
      !/--remote-debugging-port|--remote-allow-origins|# added by procdeck/.test(
        l,
      ),
  );
  if (enable)
    kept.push(
      "# added by procdeck: lets procdeck list tabs with per-tab js memory",
      `--remote-debugging-port=${port}`,
    );
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, kept.join("\n").replace(/\n*$/, "\n").replace(/^\n+/, ""));
  console.log(
    enable
      ? `${c.gr("✓")} added --remote-debugging-port=${port} to ${f}\n  Restart Helium to apply it.\n  ${c.am("note")} any local program can then drive the browser via 127.0.0.1:${port}. Undo with ${c.cy("procdeck tabs disable")}.`
      : `${c.gr("✓")} removed the DevTools port from ${f}. Restart Helium to apply it.`,
  );
}

const HELP = `${c.b("procdeck")} ${c.gy("v" + VERSION)}: see everything running on your machine

${c.b("Usage")}  procdeck [command] [--json]

${c.b("Inspect")}
  ${c.cy("status")}              overview: servers, docker, browsers, top apps (default)
  ${c.cy("ports")} [--all]       listening servers (--all includes root/system ports)
  ${c.cy("docker")} [--all]      containers with cpu/mem (--all includes stopped)
  ${c.cy("tabs")}                browser processes + open tabs
  ${c.cy("top")} [-n 15] [--cpu] heaviest apps by memory (or cpu)
  ${c.cy("watch")} [-n 2]        live-refreshing status

${c.b("Act")}
  ${c.cy("kill")} <pid|:port> [-9]       SIGTERM (or SIGKILL) a process, or whatever owns a port
  ${c.cy("docker")} <stop|start|restart> <name|id>
  ${c.cy("tabs")} <enable|disable> [--port 9222] [--flags-file helium-browser-flags.conf]
                         toggle Helium's DevTools port for per-tab memory

${c.b("Dashboard")}  ${c.gy(uiUrl)}
  ${c.cy("serve")} [--port N]      run the web UI in the foreground
  ${c.cy("open")}                  open the dashboard (starts the service if needed)
  ${c.cy("start|stop|restart")}    control the systemd --user service
  ${c.cy("logs")}                  follow the service logs
`;

async function main() {
  const cmd = pos[0] ?? "status";
  switch (cmd) {
    case "help":
    case "-h":
      console.log(HELP);
      return;
    case "version":
      console.log(VERSION);
      return;
    case "serve": {
      const { serve } = await import("./server.ts");
      const port = Number(opt("--port", String(PORT)));
      const s = serve(port, opt("--host", "127.0.0.1"));
      console.log(`procdeck ${VERSION} → http://localhost:${s.port}`);
      return;
    }
    case "status": {
      const S = await snap(true);
      if (JSON_OUT) return console.log(JSON.stringify(S));
      printSystem(S);
      printServers(S);
      printDocker(S.docker);
      printBrowsers(S);
      printApps(S, 8, "mem");
      console.log(
        c.gy(
          `\n  dashboard: ${uiUrl}${(await serverUp()) ? "" : "  (not running: procdeck start)"}`,
        ),
      );
      return;
    }
    case "watch": {
      const every = Number(opt("-n", "2")) * 1000;
      process.on("SIGINT", () => {
        process.stdout.write("\x1b[?25h");
        process.exit(0);
      });
      process.stdout.write("\x1b[?25l");
      await snapshot({ stopped: false });
      for (;;) {
        await Bun.sleep(every);
        const S = await snapshot({ stopped: false });
        process.stdout.write("\x1b[H\x1b[2J");
        printSystem(S);
        printServers(S);
        printDocker(S.docker);
        printBrowsers(S);
        printApps(S, 10, "mem");
        console.log(
          c.gy(`\n  refreshing every ${every / 1000}s · ctrl-c to quit`),
        );
      }
    }
    case "ports":
    case "servers": {
      const S = await snap();
      if (JSON_OUT) return console.log(JSON.stringify(S.servers));
      return printServers(S, flags.has("--all") || flags.has("-a"));
    }
    case "docker": {
      const sub = pos[1];
      if (
        sub &&
        ["stop", "start", "restart", "pause", "unpause"].includes(sub)
      ) {
        if (!pos[2])
          throw new Error("usage: procdeck docker " + sub + " <name|id>");
        await dockerAction(pos[2], sub as any);
        return console.log(`${c.gr("✓")} ${sub} ${pos[2]}`);
      }
      const all = flags.has("--all") || flags.has("-a");
      await docker(0, all);
      await Bun.sleep(350);
      const D = await docker(0, all);
      if (JSON_OUT) return console.log(JSON.stringify(D));
      return printDocker(D, all);
    }
    case "tabs":
    case "browser":
    case "browsers": {
      if (pos[1] === "enable" || pos[1] === "disable")
        return tabsToggle(pos[1] === "enable");
      const S = await snap();
      if (JSON_OUT) return console.log(JSON.stringify(S.browsers));
      return printBrowsers(S, true);
    }
    case "top":
    case "apps": {
      const S = await snap();
      if (JSON_OUT) return console.log(JSON.stringify(S.apps));
      return printApps(
        S,
        Number(opt("-n", "15")),
        flags.has("--cpu") ? "cpu" : "mem",
      );
    }
    case "kill": {
      const target = pos[1];
      if (!target) throw new Error("usage: procdeck kill <pid|:port> [-9]");
      const sig =
        flags.has("-9") || flags.has("--force") ? "SIGKILL" : "SIGTERM";
      let pids: number[] = [];
      if (!/^:?\d+$/.test(target))
        throw new Error("target must be a pid (1234) or a port (:5173)");
      if (target.startsWith(":")) {
        const port = Number(target.slice(1));
        const S = await snapshot();
        pids = S.servers
          .filter((s) => s.ports.includes(port) && s.pid)
          .map((s) => s.pid!);
        if (!pids.length)
          throw new Error(`no visible process listens on :${port}`);
      } else pids = [Number(target)];
      for (const p of pids) {
        killPid(p, sig);
        console.log(`${c.gr("✓")} ${sig} → ${p}`);
      }
      return;
    }
    case "open": {
      if (!(await serverUp())) {
        if (sh(["systemctl", "--user", "start", "procdeck.service"]) !== 0) {
          console.log(
            c.am("service not installed: starting a detached server"),
          );
          Bun.spawn(["bun", "--smol", import.meta.path, "serve"], {
            stdio: ["ignore", "ignore", "ignore"],
          }).unref();
        }
        for (let i = 0; i < 20 && !(await serverUp()); i++)
          await Bun.sleep(100);
      }
      Bun.spawn(["xdg-open", uiUrl], {
        stdio: ["ignore", "ignore", "ignore"],
      }).unref();
      console.log(uiUrl);
      return;
    }
    case "start":
    case "stop":
    case "restart":
    case "enable":
    case "disable":
      process.exitCode = sh(["systemctl", "--user", cmd, "procdeck.service"]);
      if (cmd === "start" || cmd === "restart") console.log(uiUrl);
      return;
    case "logs":
      process.exitCode = sh([
        "journalctl",
        "--user",
        "-u",
        "procdeck.service",
        "-f",
        "-n",
        "50",
      ]);
      return;
    default:
      console.log(HELP);
      process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(c.rd("error: ") + (e?.message ?? e));
  process.exit(1);
});
