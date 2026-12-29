import { resolve } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import project from "../protocol/src/project.json" with { type: "json" };
import { gallery } from "./gallery.ts";

const here = import.meta.dirname;

// Plain files for GitHub Pages, under the path it serves the repo at.
export default defineConfig({
  base: `${new URL(project.site).pathname.replace(/\/$/, "")}/`,
  plugins: [svelte(), gallery()],
  server: { port: 1430, strictPort: true },
  preview: { port: 1431, strictPort: true },
  build: { target: "es2022", chunkSizeWarningLimit: 1500, rolldownOptions: { input: { index: resolve(here, "index.html"), play: resolve(here, "play/index.html") } } },
});
