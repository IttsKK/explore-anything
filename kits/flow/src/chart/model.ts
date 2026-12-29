import { edgeId, on } from "./graph.ts";
import { routeOf, type TokenRoute } from "./route.ts";
import type { ChartState } from "./spec.ts";

export interface ChartModel {
  /** Whole nodes drawn: at least one, at most all. */
  shown: number;
  routes: Record<string, TokenRoute>;
  /** Where each node sits in the list, for what's shown. */
  order: Record<string, number>;
  values: Record<string, number | null>;
}

/** How far a token's lead has got, in hops, as goals and readouts see it. */
export function leadAt(at: number, r: TokenRoute, repeat: boolean): number {
  const L = r.hops.length;
  if (L === 0) return 0;
  if (repeat && r.closed) return ((at % L) + L) % L;
  return Math.max(0, Math.min(at, r.reach));
}

/** Routes, what's shown and every published value, from the state alone. */
export function chartModel(s: ChartState): ChartModel {
  const shown = Math.max(1, Math.min(s.nodes.length, Math.floor(s.shown ?? s.nodes.length)));
  const order = Object.fromEntries(s.nodes.map((n, i) => [n.id, i]));
  const routes = Object.fromEntries(s.tokens.map((t) => [t.id, routeOf(t, s.nodes, s.edges)]));
  const values: Record<string, number | null> = { shown };
  const reached = new Set<string>();
  for (const t of s.tokens) {
    const r = routes[t.id]!;
    const L = r.hops.length;
    const lead = leadAt(t.at, r, t.repeat);
    if (t.at >= 0) r.nodes.forEach((id, k) => k <= Math.min(r.reach, t.repeat && !r.closed && t.at >= L ? L : lead) && reached.add(id));
    values[`tokens.${t.id}.hop`] = Math.floor(lead + 1e-9);
    values[`tokens.${t.id}.hops`] = L;
    values[`tokens.${t.id}.arrived`] = L > 0 && !r.closed && t.at >= L && r.reach === L ? 1 : 0;
    values[`tokens.${t.id}.routed`] = r.routed ? 1 : 0;
    values[`tokens.${t.id}.cost`] = r.cost;
  }
  for (const n of s.nodes) {
    values[`nodes.${n.id}.reached`] = reached.has(n.id) ? 1 : 0;
    values[`nodes.${n.id}.up`] = on(n.up, true) ? 1 : 0;
  }
  for (const e of s.edges) values[`edges.${edgeId(e)}.up`] = on(e.up, true) ? 1 : 0;
  return { shown, routes, order, values };
}

const nameOf = (s: ChartState, id: string) => s.nodes.find((n) => n.id === id)?.label ?? id;

/** The middle of a route in words: "via R1 and R3 (cost 5)". */
export function viaWords(s: ChartState, r: TokenRoute): string {
  if (!r.routed) return "no route is left";
  const middle = r.nodes.slice(1, -1).map((id) => nameOf(s, id));
  const via = middle.length === 0 ? "straight there" : `via ${middle.length === 1 ? middle[0] : `${middle.slice(0, -1).join(", ")} and ${middle.at(-1)}`}`;
  return r.cost === null ? via : `${via} (cost ${Math.round(r.cost * 10) / 10})`;
}

/** What the chart shows, for screen readers. */
export function describeChart(s: ChartState, m: ChartModel): string {
  const parts = [`${m.shown} of ${s.nodes.length} parts`, `${s.edges.length} links`];
  for (const t of s.tokens) {
    const r = m.routes[t.id]!;
    parts.push(r.routed ? `${t.id} at hop ${m.values[`tokens.${t.id}.hop`]} of ${r.hops.length}` : `${t.id}: no route`);
  }
  return `Flow chart: ${parts.join(", ")}`;
}

export { nameOf };
