import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { KitManifest } from "@explore/protocol";
import { conceptKit } from "@explore/protocol/concept";

/**
 * Development only, for the review studio's fresh lessons (app/fresh.ts):
 * EXPLORE_DEV_CONCEPT=<path to kits/<id>> swaps that kit for its concept
 * (kits/<id>/idea/kit.json), so a fresh agent teaches with a kit before it's built.
 * EXPLORE_DEV_WITHOUT=<id> leaves that kit out, to see how agents teach without it.
 */
export function withConcept(kits: KitManifest[], dir = process.env.EXPLORE_DEV_CONCEPT, without = process.env.EXPLORE_DEV_WITHOUT): KitManifest[] {
  if (without) kits = kits.filter((k) => k.id !== without);
  if (!dir) return kits;
  const id = basename(dir);
  const concept = conceptKit(id, JSON.parse(readFileSync(join(dir, "idea", "kit.json"), "utf8")));
  return [...kits.filter((k) => k.id !== id), concept];
}
