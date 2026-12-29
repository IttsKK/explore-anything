import { cp, copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { build } from "esbuild";

const pkg = JSON.parse(await readFile("package.json", "utf8"));
await mkdir("dist", { recursive: true });

// The CLI. `skills`, `add-mcp` and `@clack/prompts` stay external: they're real
// dependencies of the published package. Workspace code (@explore/*) is bundled in.
await build({
  entryPoints: ["src/cli.ts"],
  outfile: "dist/cli.mjs",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  external: ["skills", "add-mcp", "@clack/prompts"],
  define: { __EXA_VERSION__: JSON.stringify(pkg.version) },
  banner: { js: "#!/usr/bin/env node" },
  logLevel: "warning",
});

// The MCP server, built by @explore/server, ships alongside.
await copyFile("../server/dist/server.mjs", "dist/server.mjs");
// The lesson window itself, for lessons in a browser (built by @explore/app).
await rm("dist/ui", { recursive: true, force: true });
await cp("../app/dist", "dist/ui", { recursive: true });
console.log("installer → dist/cli.mjs, dist/server.mjs, dist/ui");
