import { build } from "esbuild";
import { readFileSync } from "node:fs";

const catalogue = JSON.parse(readFileSync("src/showcases.json", "utf8"));
const scenes = {};
for (const { id, kit, requires } of catalogue) {
  const file = `../kits/${kit}/examples/${id}.json`;
  const { steps } = JSON.parse(readFileSync(file, "utf8"));
  // The demo may teach across multiple steps. Only its opening scene is reusable.
  if (!Array.isArray(steps) || !steps[0]) throw new Error(id + " needs an opening scene");
  const kinds = new Set(steps[0].changes.flatMap(change => change.do === "add" ? change.items.map(item => item.kind) : []));
  if (!kinds.size || requires.length !== kinds.size || !requires.every(kind => kinds.has(kind))) {
    throw new Error(id + " requires must match the components in its opening scene");
  }
  scenes[id] = JSON.stringify(steps[0]);
}

// One self-contained file: installed to ~/.explore-anything/bin/server.mjs and run with node.
await build({
  entryPoints: ["src/main.ts"],
  outfile: "dist/server.mjs",
  bundle: true,
  define: { EXPLORE_SCENES: JSON.stringify(scenes) },
  platform: "node",
  target: "node22",
  format: "esm",
  minify: false,
  legalComments: "none",
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire as __exaRequire } from 'node:module'; const require = __exaRequire(import.meta.url);",
  },
  conditions: ["node", "import"],
  logLevel: "warning",
});
console.log("server → dist/server.mjs");
