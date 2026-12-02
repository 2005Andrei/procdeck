import type { Snapshot } from "../../../src/collect.ts";
export type {
  Snapshot,
  Server,
  Container,
  Browser,
  Tab,
  AppGroup,
} from "../../../src/collect.ts";

export async function getSnapshot(): Promise<Snapshot> {
  const r = await fetch("/api/snapshot", { cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

export async function post(path: string, body: unknown) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-procdeck": "1" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "HTTP " + r.status);
  return j;
}
