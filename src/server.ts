import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";
import {
  snapshot,
  killPid,
  dockerAction,
  cdpCommand,
  type Snapshot,
} from "./collect.ts";

const HOST_OK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const DIST = join(import.meta.dir, "../dist");
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
};
type Asset = {
  body: Uint8Array;
  gz: Uint8Array | null;
  type: string;
  immutable: boolean;
};

function loadAssets(): Map<string, Asset> {
  const out = new Map<string, Asset>();
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) {
        walk(p);
        continue;
      }
      const body = readFileSync(p);
      const type = MIME[extname(p)] ?? "application/octet-stream";
      const gz =
        /text|javascript|svg|json/.test(type) && body.length > 512
          ? Bun.gzipSync(body)
          : null;
      out.set("/" + relative(DIST, p), {
        body,
        gz,
        type,
        immutable: p.includes("/assets/"),
      });
    }
  };
  try {
    walk(DIST);
  } catch {}
  return out;
}
const NOT_BUILT = `<!doctype html><meta charset=utf-8><title>procdeck</title><body style="font:14px system-ui;background:#0b0d12;color:#ccc;padding:40px">
<h2>procdeck UI is not built</h2><p>Run <code>just build</code> (or <code>bun install && bun run build</code>) in the procdeck repo, then reload.</p>
<p>The API is up: <a style="color:#a78bfa" href="/api/snapshot">/api/snapshot</a></p>`;

export function serve(port: number, host = "127.0.0.1") {
  const assets = loadAssets();
  let cache: { t: number; v: Promise<Snapshot> } | null = null;
  const getSnap = () => {
    if (!cache || Date.now() - cache.t > 700)
      cache = { t: Date.now(), v: snapshot({ selfPort: port }) };
    return cache.v;
  };
  const json = (v: unknown, status = 200) =>
    new Response(JSON.stringify(v), {
      status,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    });

  const server = Bun.serve({
    hostname: host,
    port,
    idleTimeout: 30,
    async fetch(req) {
      const url = new URL(req.url);
      if (!HOST_OK.test(req.headers.get("host") ?? ""))
        return new Response("forbidden host", { status: 403 });
      if (req.method === "POST") {
        if (req.headers.get("x-procdeck") !== "1")
          return json({ error: "missing x-procdeck header" }, 403);
        try {
          const body: any = await req.json().catch(() => ({}));
          if (url.pathname === "/api/kill") {
            killPid(
              Number(body.pid),
              body.signal === "SIGKILL" ? "SIGKILL" : "SIGTERM",
            );
            cache = null;
            return json({ ok: true });
          }
          if (url.pathname === "/api/docker") {
            if (
              !["stop", "start", "restart", "pause", "unpause"].includes(
                body.action,
              )
            )
              return json({ error: "bad action" }, 400);
            await dockerAction(String(body.id), body.action);
            cache = null;
            return json({ ok: true });
          }
          if (url.pathname === "/api/tab") {
            if (!["close", "activate"].includes(body.action))
              return json({ error: "bad action" }, 400);
            await cdpCommand(Number(body.port), body.action, String(body.id));
            cache = null;
            return json({ ok: true });
          }
        } catch (e: any) {
          return json({ error: String(e?.message ?? e) }, 500);
        }
        return json({ error: "not found" }, 404);
      }
      if (url.pathname === "/api/snapshot") return json(await getSnap());
      if (url.pathname === "/api/health")
        return json({ ok: true, pid: process.pid });
      if (req.method !== "GET" && req.method !== "HEAD")
        return new Response("method not allowed", { status: 405 });
      const a = assets.get(url.pathname === "/" ? "/index.html" : url.pathname);
      if (a) {
        const gz =
          a.gz && (req.headers.get("accept-encoding") ?? "").includes("gzip");
        return new Response((gz ? a.gz! : a.body) as BodyInit, {
          headers: {
            "content-type": a.type,
            "cache-control": a.immutable
              ? "public, max-age=31536000, immutable"
              : "no-cache",
            ...(gz ? { "content-encoding": "gzip" } : {}),
          },
        });
      }
      if (url.pathname === "/" && !assets.size)
        return new Response(NOT_BUILT, {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      return new Response("not found", { status: 404 });
    },
  });
  return server;
}
