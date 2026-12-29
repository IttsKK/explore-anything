import type { KitUI } from "@explore/kit-core";
import builtins from "../../protocol/src/builtins.json";

/**
 * Built-in kits: the ids in protocol/src/builtins.json, always enabled. In
 * development every kits/<id> package with a ui.ts is also discovered, so a new
 * kit shows up mid-build. Kits load independently, so one that fails (e.g.
 * mid-edit in development) never takes the others down.
 */
type Loader = () => Promise<{ default: KitUI }>;
const uiModules = import.meta.glob<{ default: KitUI }>("../../kits/*/src/ui.ts");

/**
 * The loader for each built-in id, in catalogue order. An id with no
 * kits/<id>/src/ui.ts is reported in `missing`, never silently dropped: the
 * app build (vite.config.ts) and the app tests both fail on it.
 */
export function builtinLoaders(modules: Record<string, Loader>, ids: readonly string[]): { loaders: Record<string, Loader>; missing: string[] } {
  const byId = new Map<string, [string, Loader]>();
  for (const [path, load] of Object.entries(modules)) {
    const id = /\/kits\/([^/]+)\/src\/ui\.ts$/.exec(path)?.[1];
    if (id) byId.set(id, [path, load]);
  }
  const loaders: Record<string, Loader> = {};
  const missing: string[] = [];
  for (const id of ids) {
    const found = byId.get(id);
    if (found) loaders[found[0]] = found[1];
    else missing.push(id);
  }
  return { loaders, missing };
}

const loaders: Record<string, Loader> = (() => {
  if (import.meta.env.DEV) return { ...uiModules };
  const { loaders: built, missing } = builtinLoaders(uiModules, builtins);
  if (missing.length) console.error("[exa] built-in kits have no ui module:", missing.join(", "));
  return built;
})();
// Prototype visuals for concept review: development only.
if (import.meta.env.DEV) loaders["./dev/proto/ui.ts"] = () => import("./dev/proto/ui.ts");

/** Filled by loadKits() before any view mounts. */
export const kits: KitUI[] = [];

export async function loadKits(): Promise<void> {
  const results = await Promise.allSettled(Object.entries(loaders).map(async ([path, load]) => ({ path, kit: (await load()).default })));
  for (const r of results) {
    if (r.status === "fulfilled") kits.push(r.value.kit);
    else console.error("[exa] kit failed to load:", r.reason);
  }
  // A concept-stage kit stands in for the built one (?concept=<id>, studio fresh lessons).
  const concept = import.meta.env.DEV ? new URLSearchParams(location.search).get("concept") : null;
  if (concept) {
    const { conceptKitUI } = await import("./dev/proto/concept.ts");
    const ui = await conceptKitUI(concept).catch((e: Error) => console.error("[exa]", e.message));
    if (ui) kits.splice(0, kits.length, ...kits.filter((k) => k.manifest.id !== concept), ui);
  }
  kits.sort((a, b) => order(a.manifest.id) - order(b.manifest.id) || a.manifest.id.localeCompare(b.manifest.id));
}

/** Foundational kits first; the rest alphabetically. */
function order(id: string): number {
  const first = ["math", "physics", "canvas"];
  const i = first.indexOf(id);
  return i < 0 ? first.length : i;
}
