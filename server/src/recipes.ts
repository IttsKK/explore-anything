import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { StepInput, type KitManifest, type StepDraft } from "@explore/protocol";
import { z } from "zod";
import type { Entry } from "./discovery.ts";
import { paths } from "./paths.ts";
import { sceneLoader, showcases } from "./showcases.ts";
import { techniques } from "./techniques.ts";

export const Descriptor = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,59}$/),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  use: z.string().min(1).max(240),
  terms: z.array(z.string().min(1).max(60)).min(1).max(30),
  requires: z.array(z.string().max(80)).min(1).max(12),
});
export const Catalogue = z.strictObject({ version: z.literal(1), recipes: z.array(Descriptor).max(5000) });

export function readData(file: string, maxBytes: number): unknown {
  const info = statSync(file);
  if (!info.isFile() || info.size > maxBytes) throw new Error("Invalid recipe file or size");
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Only the local index is read during discovery. Recipe bodies are plain step drafts. */
export function createRecipes(kits: readonly KitManifest[], root = join(paths.home(), "recipes")) {
  const available = new Set(kits.flatMap((kit) => kit.components.map((c) => kit.id + "." + c.type)));
  const entries: Entry[] = [];
  const loaders = new Map<string, () => StepDraft>();
  const componentsOnly = process.env.EXPLORE_SHARED_ONLY === "components";
  if (!componentsOnly && available.has("sketch.drawing")) {
    for (const [id, technique] of Object.entries(techniques)) {
      entries.push({ id, type: "technique", use: technique.use, terms: technique.terms });
      loaders.set(id, () => StepInput.parse(technique.step));
    }
  }
  const sharedOnly = componentsOnly || process.env.EXPLORE_SHARED_ONLY === "1";
  if (!sharedOnly) {
    for (const scene of showcases) {
      if (!scene.requires.every(kind => available.has(kind))) continue;
      const load = sceneLoader(scene);
      if (!load) continue;
      entries.push({ ...scene, type: "recipe" });
      loaders.set(scene.id, () => StepInput.strict().parse(load()));
    }
  }
  if (!sharedOnly) try {
    const index = Catalogue.parse(readData(join(root, "index.json"), 2_000_000));
    for (const { id, use, terms, requires, version } of index.recipes) {
      if (showcases.some(scene => scene.id === id) || loaders.has(id) || !requires.every((kind) => available.has(kind))) continue;
      entries.push({ id, type: "recipe", use, terms, requires });
      loaders.set(id, () => {
        const step = StepInput.strict().parse(readData(join(root, id + "-" + version + ".json"), 128_000));
        for (const change of step.changes ?? []) {
          if (change.do === "add" && change.items.some((item) => !requires.includes(item.kind))) {
            throw new Error("Recipe uses a component absent from its requirements");
          }
        }
        return step;
      });
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("Ignoring invalid local recipe index", error);
  }
  return {
    sharedOnly, entries,
    load(id: string): StepDraft {
      const load = loaders.get(id);
      if (!load) throw new Error("Unknown or unavailable recipe. Search list_kits with query.");
      return load();
    },
  };
}

export type Recipes = ReturnType<typeof createRecipes>;
