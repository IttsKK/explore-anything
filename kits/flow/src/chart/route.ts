import { alg, Graph } from "@dagrejs/graphlib";
import { edgeId, hopsOf, on, twoWay, type EdgeLike, type Hop } from "./graph.ts";

/** Keeps equal-cost paths apart, favouring edges listed first, so a route never flickers between ties. */
const TIE = 1e-6;

interface NodeLike {
  id: string;
  up?: number | undefined;
}

/**
 * The cheapest path from one node to another over working links (link-state routing):
 * arrows one way, every other style both ways; cut links and downed nodes are skipped.
 * Null when every path is cut.
 */
export function leastCost(nodes: NodeLike[], edges: EdgeLike[], from: string, to: string): { route: string[]; cost: number } | null {
  const up = new Set(nodes.filter((n) => on(n.up, true)).map((n) => n.id));
  if (!up.has(from) || !up.has(to)) return null;
  if (from === to) return { route: [from], cost: 0 };
  const g = new Graph({ directed: true, multigraph: true });
  for (const n of up) g.setNode(n);
  edges.forEach((e, i) => {
    if (!on(e.up, true) || !up.has(e.from) || !up.has(e.to) || e.from === e.to) return;
    const weight = (e.cost ?? 1) + TIE * (i + 1);
    g.setEdge(e.from, e.to, weight, `${edgeId(e)}>`);
    if (twoWay(e)) g.setEdge(e.to, e.from, weight, `${edgeId(e)}<`);
  });
  const best = alg.dijkstra(g, from, (e) => g.edge(e) as number, (v) => g.outEdges(v) ?? []);
  if (!best[to] || !Number.isFinite(best[to].distance)) return null;
  const route = [to];
  for (let v = to; v !== from; ) {
    v = best[v]!.predecessor;
    route.unshift(v);
  }
  const { hops } = hopsOf(edges, route);
  return { route, cost: hops.reduce((sum, h) => sum + (edges[h.index]!.cost ?? 1), 0) };
}

export interface TokenRoute {
  /** The nodes visited, in order. */
  nodes: string[];
  hops: Hop[];
  /** False when a from/to token has no working path. */
  routed: boolean;
  /** Total cost of a from/to route, else null. */
  cost: number | null;
  /** Circulates: ends where it starts, and repeats. */
  closed: boolean;
  /**
   * How far along it can get: the hop count, or fewer when a link or node on a fixed
   * route is cut (the token waits before the gap).
   */
  reach: number;
}

interface TokenLike {
  repeat?: boolean | undefined;
  route?: string[] | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

/** Where a token goes: its fixed route, or the cheapest working path right now. */
export function routeOf(t: TokenLike, nodes: NodeLike[], edges: EdgeLike[]): TokenRoute {
  if (t.route) {
    const { hops } = hopsOf(edges, t.route);
    const upNode = new Map(nodes.map((n) => [n.id, on(n.up, true)]));
    let reach = hops.length;
    for (const [i, h] of hops.entries()) {
      if (!on(edges[h.index]!.up, true) || !upNode.get(h.to) || !upNode.get(h.from)) {
        reach = i;
        break;
      }
    }
    const closed = !!t.repeat && t.route.length > 2 && t.route[0] === t.route.at(-1);
    return { nodes: t.route, hops, routed: reach === hops.length, cost: null, closed, reach };
  }
  const from = t.from ?? "";
  const found = leastCost(nodes, edges, from, t.to ?? from);
  if (!found) return { nodes: [from], hops: [], routed: false, cost: null, closed: false, reach: 0 };
  const { hops } = hopsOf(edges, found.route);
  return { nodes: found.route, hops, routed: true, cost: found.cost, closed: false, reach: hops.length };
}

/** A short key for a route, to notice when it changes. */
export const routeKey = (r: TokenRoute): string => `${r.nodes.join(">")}|${r.reach}`;

/** Hops the two routes share from the start, along the same edges. */
export function sharedHops(a: TokenRoute, b: TokenRoute): number {
  let n = 0;
  while (n < a.hops.length && n < b.hops.length && a.hops[n]!.edge === b.hops[n]!.edge && a.hops[n]!.to === b.hops[n]!.to) n++;
  return n;
}
