export const fmtB = (b: number | undefined | null) => {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(4, Math.floor(Math.log(b) / Math.log(1024)));
  const v = b / 1024 ** i;
  return (v >= 100 || i < 2 ? v.toFixed(0) : v.toFixed(1)) + " " + u[i];
};
export const fmtCpu = (c: number) =>
  c < 0.05 ? "0%" : c < 10 ? c.toFixed(1) + "%" : c.toFixed(0) + "%";
export const fmtUp = (s: number) => {
  const d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};
const hash = (s: string) => {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
};
export const hue = (s: string) => `hsl(${hash(s) % 360} 38% 68%)`;

const KIND: Record<string, [string, string]> = {
  vite: ["Vi", "#a78bfa"],
  next: ["Nx", "#e7e9ef"],
  astro: ["As", "#fb923c"],
  nuxt: ["Nu", "#34d399"],
  sveltekit: ["Sk", "#ff5d2a"],
  bun: ["Bn", "#f9e0b8"],
  node: ["Js", "#34d399"],
  deno: ["De", "#e7e9ef"],
  uvicorn: ["Uv", "#2dd4bf"],
  fastapi: ["Fa", "#2dd4bf"],
  gunicorn: ["Gu", "#34d399"],
  flask: ["Fl", "#e7e9ef"],
  django: ["Dj", "#34d399"],
  python: ["Py", "#fbbf24"],
  "http.server": ["Py", "#fbbf24"],
  jupyter: ["Ju", "#fb923c"],
  streamlit: ["St", "#f87171"],
  claude: ["Cl", "#d97757"],
  docker: ["Dk", "#38bdf8"],
  matlab: ["Ml", "#fb923c"],
  ollama: ["Ol", "#e7e9ef"],
  postgres: ["Pg", "#60a5fa"],
  redis: ["Rd", "#f87171"],
  mysql: ["My", "#60a5fa"],
  mongo: ["Mg", "#34d399"],
  vscode: ["Vs", "#60a5fa"],
  system: ["··", "#5d6476"],
  rails: ["Rb", "#f87171"],
  ruby: ["Rb", "#f87171"],
  php: ["Ph", "#a5b4fc"],
  go: ["Go", "#22d3ee"],
  java: ["Jv", "#fb923c"],
};
export const kind = (k: string): [string, string] =>
  KIND[k] ?? [
    String(k || "?")
      .slice(0, 2)
      .replace(/^./, (c) => c.toUpperCase()),
    hue(k),
  ];

export const DEV = new Set([
  "vite",
  "next",
  "astro",
  "nuxt",
  "sveltekit",
  "webpack",
  "remix",
  "storybook",
  "parcel",
  "wrangler",
  "expo",
  "bun",
  "node",
  "deno",
  "uvicorn",
  "gunicorn",
  "asgi",
  "fastapi",
  "flask",
  "django",
  "jupyter",
  "http.server",
  "streamlit",
  "python",
  "ruby",
  "rails",
  "php",
  "go",
  "java",
  "cargo",
  "postgres",
  "redis",
  "mysql",
  "mongo",
  "ollama",
  "docker",
  "nginx",
  "caddy",
]);
export const TYPE_COLOR: Record<string, string> = {
  renderer: "#b9bdf8",
  extension: "#d8a3d9",
  gpu: "#93c9e6",
  browser: "#8ea4e8",
  utility: "#e5c07b",
  zygote: "#575a70",
  crashpad: "#3c3f55",
};
export const typeColor = (t: string) => TYPE_COLOR[t.split(":")[0]] ?? "#8c8fa6";

export function domain(u: string) {
  try {
    const x = new URL(u);
    return x.protocol.startsWith("http")
      ? x.hostname.replace(/^www\./, "")
      : x.protocol.replace(":", "") + "://" + x.hostname;
  } catch {
    return u;
  }
}
