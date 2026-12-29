import { dist, lerp, type Pt } from "./geometry.ts";
import type { TokenRoute } from "./route.ts";
import type { Geometry } from "./tokens.ts";

/** How high a flag's tip sits above its node, and how far flags stack apart. */
export const TAG_LIFT = 7;
export const TAG_STACK = 24;

/** The point just above a node where a flag's tip rests. */
const anchor = (g: Geometry, id: string): Pt | undefined => {
  const n = g.nodes[id];
  return n ? { x: n.x, y: n.y - n.h / 2 - TAG_LIFT } : undefined;
};

/** Where a flag is `p` hops along its route: gliding from one node's top to the next. */
export function tagSpot(r: TokenRoute, g: Geometry, p: number): Pt | undefined {
  const L = r.hops.length;
  const q = Math.max(0, Math.min(p, r.reach));
  const k = Math.min(Math.floor(q), Math.max(0, L - 1));
  const a = anchor(g, r.nodes[k]!);
  const b = anchor(g, r.nodes[Math.min(k + 1, r.nodes.length - 1)]!);
  if (!a || !b) return undefined;
  return lerp(a, b, L === 0 ? 0 : q - k);
}

/** Flags at the same node stack upward, sliding apart as they meet rather than jumping. */
export function stackTags(spots: Pt[]): number[] {
  return spots.map((p, i) => spots.slice(0, i).reduce((lift, q) => lift + Math.max(0, 1 - dist(p, q) / 44) * TAG_STACK, 0));
}
