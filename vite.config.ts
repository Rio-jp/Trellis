/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { devRenderPlugin } from "./scripts/dev-render-plugin.mjs";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react(), devRenderPlugin(import.meta.dirname)],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "e2e/**"],
    setupFiles: ["src/test-setup.ts"],
  },
});
