import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWorkspace, Registry, writeStep } from "@explore/engine";
import { StepInput, type KitManifest } from "@explore/protocol";
import { paths } from "./paths.ts";
import { Catalogue, Descriptor, readData } from "./recipes.ts";
import { showcases } from "./showcases.ts";
import { techniqueIds } from "./techniques.ts";

/** Local data only. Validate before making the package visible to new sessions. */
export function installRecipe(source: string, kits: readonly KitManifest[], root = join(paths.home(), "recipes")) {
  const descriptor = Descriptor.parse(readData(join(source, "recipe.json"), 8192));
  const { id, version, requires } = descriptor;
  if (showcases.some(scene => scene.id === id) || techniqueIds.some(key => key === id)) throw new Error("Reserved recipe ID");
  const available = new Set(kits.flatMap(k => k.components.map(c => k.id + "." + c.type)));
  if (!requires.every(kind => available.has(kind))) throw new Error("Missing required component");
  const step = StepInput.strict().parse(readData(join(source, "step.json"), 128_000));
  const kinds = step.changes?.flatMap(change => change.do === "add" ? change.items.map(item => item.kind) : []) ?? [];
  if (!kinds.length || kinds.some(kind => !requires.includes(kind))) throw new Error("Expected a scene using declared components");
  const workspace = createWorkspace(id, ["Try"]);
  const { warnings } = writeStep(workspace, workspace.plan[0]!.id, step, new Registry([...kits]));
  if (warnings.length) throw new Error(warnings.join("\n"));
  const body = JSON.stringify(step);
  if (Buffer.byteLength(body) > 128_000) throw new Error("Expanded recipe too large");
  mkdirSync(root, { recursive: true });
  const lock = join(root, ".install-lock");
  mkdirSync(lock);
  try {
    const file = join(root, "index.json");
    const current = existsSync(file) ? Catalogue.parse(readData(file, 2_000_000)).recipes : [];
    const recipes = [...current.filter(item => item.id !== id), descriptor];
    const index = JSON.stringify(Catalogue.parse({ version: 1, recipes }));
    if (Buffer.byteLength(index) > 2_000_000) throw new Error("Index too large");
    const target = join(root, id + "-" + version + ".json");
    if (existsSync(target)) {
      if (JSON.stringify(readData(target, 128_000)) !== body) throw new Error("Content changed. Bump the recipe version.");
    } else {
      writeFileSync(join(lock, "body"), body);
      renameSync(join(lock, "body"), target);
    }
    writeFileSync(join(lock, "index"), index);
    renameSync(join(lock, "index"), file);
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
  return id;
}
