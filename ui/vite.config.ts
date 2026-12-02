import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "node:url";

const api = `http://127.0.0.1:${process.env.PROCDECK_API_PORT ?? process.env.PROCDECK_PORT ?? 7878}`;

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [svelte()],
  build: {
    outDir: fileURLToPath(new URL("../dist", import.meta.url)),
    emptyOutDir: true,
    target: "es2022",
    assetsInlineLimit: 0,
    reportCompressedSize: true,
  },
  server: {
    port: 5180,
    strictPort: false,
    proxy: { "/api": { target: api, changeOrigin: false } },
  },
});
