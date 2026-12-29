import { on } from "./graph.ts";
import { leadAt, nameOf, viaWords } from "./model.ts";
import { routeOf, type TokenRoute } from "./route.ts";
import type { ChartState, ChartToken } from "./spec.ts";
import { spotOn, type Geometry } from "./tokens.ts";

/** How an array element is addressed in a state path: its id, else its place. */
export const segment = (el: { id?: string | undefined }, i: number): string => el.id ?? String(i);

/** What toggling a link does to every least-cost token, in words. */
function consequence(next: ChartState): string {
  const pairs = next.tokens.filter((t) => t.from !== undefined);
  if (!pairs.length) return "";
  const r = routeOf(pairs[0]!, next.nodes, next.edges);
  const name = pairs[0]!.label ?? "packets";
  return r.routed ? `; ${name} now go ${viaWords(next, r)}` : `; ${name} now have no route`;
}

/** Cuts or mends a link: the patch, and what it did, for the AI. */
export function toggleEdge(s: ChartState, i: number): { patch: Record<string, unknown>; summary: string } {
  const e = s.edges[i]!;
  const up = on(e.up, true);
  const edges = s.edges.map((x, j) => (j === i ? { ...x, up: up ? 0 : 1 } : x));
  const what = `the link between ${nameOf(s, e.from)} and ${nameOf(s, e.to)}`;
  return { patch: { edges }, summary: `${up ? "Cut" : "Mended"} ${what}${consequence({ ...s, edges })}` };
}

/** Takes a node down or brings it back. */
export function toggleNode(s: ChartState, i: number): { patch: Record<string, unknown>; summary: string } {
  const n = s.nodes[i]!;
  const up = on(n.up, true);
  const nodes = s.nodes.map((x, j) => (j === i ? { ...x, up: up ? 0 : 1 } : x));
  return { patch: { nodes }, summary: `${up ? "Took" : "Brought"} ${n.label} ${up ? "down" : "back up"}${consequence({ ...s, nodes })}` };
}

/**
 * The hops along its route nearest the pointer, preferring places close to where the
 * token already is, so a route that doubles back doesn't make it leap to the other leg.
 */
export function project(r: TokenRoute, g: Geometry, pointer: { x: number; y: number }, now: number): number {
  let best = now;
  let score = Infinity;
  const lo = Math.max(0, now - 1.5);
  const hi = Math.min(r.reach, now + 1.5);
  for (let p = lo; p <= hi + 1e-9; p += 0.01) {
    const spot = spotOn(r, g, p);
    if (!spot || spot.clear < 0.5) continue;
    const d = Math.hypot(spot.x - pointer.x, spot.y - pointer.y) + Math.abs(p - now) * 6;
    if (d < score) {
      score = d;
      best = p;
    }
  }
  return Math.round(best * 100) / 100;
}

/** "Moved req to DNS resolver (hop 1 of 4)" or "… between Browser and DNS resolver". */
export function dragSummary(s: ChartState, t: ChartToken, r: TokenRoute): string {
  const p = leadAt(t.at, r, t.repeat);
  const L = r.hops.length;
  const name = t.label ?? t.id;
  const k = Math.round(p);
  if (Math.abs(p - k) < 0.08) return `Moved ${name} to ${nameOf(s, r.nodes[k]!)} (hop ${k} of ${L})`;
  const h = Math.floor(p);
  return `Moved ${name} between ${nameOf(s, r.nodes[h]!)} and ${nameOf(s, r.nodes[h + 1]!)} (hop ${h + 1} of ${L})`;
}

