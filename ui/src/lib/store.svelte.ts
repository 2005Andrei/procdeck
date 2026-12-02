import { getSnapshot, post, type Snapshot } from "./api.ts";

function persisted<T>(key: string, init: T) {
  let v = $state<T>(init);
  try {
    const raw = localStorage.getItem("pd:" + key);
    if (raw != null) v = JSON.parse(raw);
  } catch {}
  return {
    get value() {
      return v;
    },
    set value(x: T) {
      v = x;
      localStorage.setItem("pd:" + key, JSON.stringify(x));
    },
  };
}

const HIST = 90;

class Store {
  snap = $state<Snapshot | null>(null);
  error = $state<string | null>(null);
  query = $state("");
  hist = $state({
    mem: [] as number[],
    cpu: [] as number[],
    swap: [] as number[],
  });
  toast = $state<{ msg: string; bad: boolean; id: number } | null>(null);

  rate = persisted("rate", 2000);
  showSys = persisted("showSys", false);
  showStopped = persisted("showStopped", false);
  mineOnly = persisted("mineOnly", false);
  sort = persisted<"mem" | "cpu" | "name" | "count">("sort", "mem");
  open = persisted<string[]>("open", []);

  q = $derived(this.query.trim().toLowerCase());

  match = (...xs: unknown[]) =>
    !this.q ||
    xs.some((x) =>
      String(x ?? "")
        .toLowerCase()
        .includes(this.q),
    );
  isOpen = (k: string) => this.open.value.includes(k);
  toggle = (k: string) => {
    const o = this.open.value;
    this.open.value = o.includes(k)
      ? o.filter((x) => x !== k)
      : [...o, k].slice(-50);
  };

  #timer: ReturnType<typeof setTimeout> | undefined;
  #inflight = false;

  tick = async () => {
    clearTimeout(this.#timer);
    if (document.hidden || this.#inflight) return;
    this.#inflight = true;
    try {
      const s = await getSnapshot();
      this.snap = s;
      this.error = null;
      const sys = s.system,
        h = this.hist;
      const push = (a: number[], v: number) => {
        a.push(v);
        if (a.length > HIST) a.shift();
      };
      push(h.mem, sys.memUsed / sys.memTotal);
      push(h.cpu, sys.cpu / 100);
      push(h.swap, sys.swapTotal ? sys.swapUsed / sys.swapTotal : 0);
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
    this.#inflight = false;
    if (this.rate.value) this.#timer = setTimeout(this.tick, this.rate.value);
  };

  setRate = (ms: number) => {
    this.rate.value = ms;
    clearTimeout(this.#timer);
    if (ms) this.tick();
  };

  notify = (msg: string, bad = false) => {
    this.toast = { msg, bad, id: Date.now() };
  };

  act = async (path: string, body: unknown, ok: string) => {
    try {
      await post(path, body);
      this.notify(ok);
    } catch (e) {
      this.notify(e instanceof Error ? e.message : String(e), true);
    }
    setTimeout(this.tick, 350);
  };
  kill = (pid: number, force: boolean) =>
    this.act(
      "/api/kill",
      { pid, signal: force ? "SIGKILL" : "SIGTERM" },
      `Sent ${force ? "SIGKILL" : "SIGTERM"} to ${pid}`,
    );
}

export const store = new Store();
