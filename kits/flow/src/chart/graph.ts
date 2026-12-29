import type { EdgeStyle } from "./schema.ts";

/** Just what graph logic needs of an edge, so validation (raw input) and views (parsed state) share it. */
export interface EdgeLike {
  from: string;
  to: string;
  id?: string | undefined;
  style?: EdgeStyle | undefined;
  up?: number | undefined;
  cost?: number | undefined;
}

/** An edge's id: its own, else "<from>-<to>". */
export const edgeId = (e: EdgeLike): string => e.id ?? `${e.from}-${e.to}`;

/** Arrows go one way; every other style is a two-way link. */
export const twoWay = (e: EdgeLike): boolean => (e.style ?? "arrow") !== "arrow";

/** On/off fields count as on from 0.5. */
export const on = (v: number | undefined, fallback: boolean): boolean => (v === undefined ? fallback : v >= 0.5);

/** One hop of a route: which edge carries it, and whether it runs along the edge or against it. */
export interface Hop {
  from: string;
  to: string;
  edge: string;
  index: number;
  forward: boolean;
}

/**
 * The edge a hop from a to b travels on: an edge drawn a → b first, else a two-way
 * link b – a, else an arrow b → a travelled backwards (routes may go back along an arrow).
 */
export function hopEdge(edges: EdgeLike[], a: string, b: string): Hop | undefined {
  const i = edges.findIndex((e) => e.from === a && e.to === b);
  if (i >= 0) return { from: a, to: b, edge: edgeId(edges[i]!), index: i, forward: true };
  const j = edges.findIndex((e) => e.from === b && e.to === a && twoWay(e));
  const k = j >= 0 ? j : edges.findIndex((e) => e.from === b && e.to === a);
  if (k >= 0) return { from: a, to: b, edge: edgeId(edges[k]!), index: k, forward: false };
  return undefined;
}

/** The hops of a route, or the first pair with no edge between them. */
export function hopsOf(edges: EdgeLike[], route: string[]): { hops: Hop[]; missing?: [string, string] } {
  const hops: Hop[] = [];
  for (let i = 0; i + 1 < route.length; i++) {
    const hop = hopEdge(edges, route[i]!, route[i + 1]!);
    if (!hop) return { hops, missing: [route[i]!, route[i + 1]!] };
    hops.push(hop);
  }
  return { hops };
}

/** Pairs of edges that would draw on top of each other: the same way twice, or a two-way link plus another edge. */
export function duplicateEdges(edges: EdgeLike[]): [EdgeLike, EdgeLike][] {
  const out: [EdgeLike, EdgeLike][] = [];
  edges.forEach((a, i) =>
    edges.slice(i + 1).forEach((b) => {
      const same = a.from === b.from && a.to === b.to;
      const reverse = a.from === b.to && a.to === b.from;
      if (same || (reverse && (twoWay(a) || twoWay(b)))) out.push([a, b]);
    }),
  );
  return out;
}

/** A two-way pair: an arrow each way between the same two nodes, drawn as parallel curves. */
export function hasReverse(edges: EdgeLike[], e: EdgeLike): boolean {
  return e.from !== e.to && edges.some((o) => o !== e && o.from === e.to && o.to === e.from);
}

/** A list of ids for messages: "a", "b", "c". */
export const listIds = (ids: string[]): string => ids.map((id) => `"${id}"`).join(", ");
