import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";
import { studio } from "./studio.ts";

/** A built-in kit with no ui module would ship a window that cannot draw it: fail the build instead. */
function builtinKits(): Plugin {
  return {
    name: "exa-builtin-kits",
    apply: "build",
    buildStart() {
      const ids: string[] = JSON.parse(readFileSync(resolve(import.meta.dirname, "../protocol/src/builtins.json"), "utf8"));
      const missing = ids.filter((id) => !existsSync(resolve(import.meta.dirname, `../kits/${id}/src/ui.ts`)));
      if (missing.length) this.error(`built-in kits have no kits/<id>/src/ui.ts: ${missing.join(", ")}`);
    },
  };
}

// Tauri expects a fixed dev port and serves the built files from ../dist.
export default defineConfig({
  plugins: [svelte(), studio(), builtinKits()],
  clearScreen: false,
  // No error overlay: kits load independently, so one broken kit mid-edit shouldn't cover the others.
  server: { port: 1420, strictPort: true, hmr: { overlay: false } },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  // mathjs is large; it is loaded once, locally, in a desktop app.
  build: { target: "es2022", outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
