// Loads the engine and every kit's manifest (TypeScript) into a plain Node script, by
// bundling them on the fly with esbuild. Kits are found by being under kits/.
import { build } from "esbuild";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = new URL("../../", import.meta.url).pathname;

/**
 * { engine, kits: KitManifest[], instructions(kits, settings) }. With `dev`, also the prototype
 * kit (proto.frame, app/src/dev/proto) as `proto`, and `conceptKit(id, kit.json)`, which reads a
 * concept-stage kit's idea/kit.json as the lesson window does.
 */
export async function loadEngine({ dev = false, probes = false } = {}) {
  const ids = readdirSync(join(ROOT, "kits")).filter((id) => existsSync(join(ROOT, "kits", id, "src/manifest.ts")));
  const contents = [
    ...(probes ? [`export { probe } from "${ROOT}scripts/lib/demo-probes.ts";`] : []),
    `export * as engine from "${ROOT}engine/src/index.ts";`,
    `export { instructions } from "${ROOT}server/src/instructions.ts";`,
    ...ids.map((id, i) => `import k${i} from "${ROOT}kits/${id}/src/manifest.ts";`),
    `export const kits = [${ids.map((_, i) => `k${i}`).join(", ")}];`,
    ...(dev ? [`export { default as proto } from "${ROOT}app/src/dev/proto/spec.ts";`, `export { conceptKit } from "${ROOT}protocol/src/concept.ts";`] : []),
  ].join("\n");
  const out = await build({ stdin: { contents, resolveDir: ROOT, loader: "ts" }, bundle: true, platform: "node", format: "esm", write: false, logLevel: "error" });
  const dir = mkdtempSync(join(tmpdir(), "exa-engine-"));
  const file = join(dir, "engine.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  try {
    return await import(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
