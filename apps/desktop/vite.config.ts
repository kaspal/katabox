/// <reference types="vitest/config" />
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;
const version = (JSON.parse(readFileSync(path.resolve(import.meta.dirname, "package.json"), "utf8")) as { version: string })
  .version;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), tailwindcss()],
  // The splash (ADR 0041) shows the version without IPC.
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
    // packages/stage (vendored, no dependencies of its own) uses the app's React: one copy.
    dedupe: ["react", "react-dom"],
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },

  build: {
    // Fonts stay files: the CSP (`font-src 'self'`) blocks fonts written into the style sheet as
    // data: URLs, and KaTeX's large brackets are small enough for that. Else Vite's own rule.
    assetsInlineLimit: (file: string) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined),
    // A desktop app loads its bundle from disk; one ~600 kB chunk is fine.
    chunkSizeWarningLimit: 1024,
    // Two pages: the app, and the static startup splash (ADR 0041).
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, "index.html"),
        splash: path.resolve(import.meta.dirname, "splash.html"),
      },
    },
  },

  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // Room for the slow lazy-route tests under load (async waits are capped at 10 s in
    // setup.ts), and half the cores, so the suite does not starve itself on a busy
    // machine.
    testTimeout: 20_000,
    hookTimeout: 20_000,
    maxWorkers: Math.max(1, Math.floor(os.availableParallelism() / 2)),
  },
}));
