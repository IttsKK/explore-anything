import type { KitManifest, StepDraft } from "@explore/protocol";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const ROOT = new URL("../../", import.meta.url).pathname;

/**
 * Kits built before the kit pipeline existed. They pass the same gates except
 * where noted, and lose each exemption once brought up to date.
 */
export const LEGACY: Record<string, { examples: string; spec: boolean; described: boolean }> = {
  math: { examples: "docs/examples", spec: false, described: true },
  diagram: { examples: "docs/examples", spec: false, described: true },
};

export interface KitDir {
  id: string;
  dir: string;
  manifest: KitManifest;
}

/** Every kit under kits/ with a manifest (kits/core is the shared toolkit, not a kit). */
export async function findKits(): Promise<KitDir[]> {
  const out: KitDir[] = [];
  for (const id of readdirSync(join(ROOT, "kits")).sort()) {
    const file = join(ROOT, "kits", id, "src/manifest.ts");
    if (!existsSync(file)) continue;
    const manifest = ((await import(file)) as { default: KitManifest }).default;
    out.push({ id, dir: join(ROOT, "kits", id), manifest });
  }
  return out;
}

export interface Lesson {
  file: string;
  title: string;
  plan: string[];
  steps: StepDraft[];
}

/** A kit's example lessons: kits/<id>/examples/*.json (legacy kits share docs/examples). */
export function examplesOf(kit: KitDir): Lesson[] {
  const dir = LEGACY[kit.id] ? join(ROOT, LEGACY[kit.id]!.examples) : join(kit.dir, "examples");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ file: join(dir, f), ...(JSON.parse(readFileSync(join(dir, f), "utf8")) as Omit<Lesson, "file">) }));
}

/** Every source file of a kit, for the hygiene checks. */
export function sourcesOf(kit: KitDir): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : /\.(ts|svelte|css)$/.test(f) ? [p] : [];
    });
  return walk(join(kit.dir, "src"));
}
