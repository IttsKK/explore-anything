import dagre from "@dagrejs/dagre";
import type { Pt } from "./geometry.ts";
import { edgeId, hasReverse, type EdgeLike } from "./graph.ts";

export interface RawLayout {
  /** Node centres, in natural units. */
  nodes: Record<string, Pt>;
  /** Each edge centre to centre through dagre's bend points (self-loops are drawn separately). */
  edges: Record<string, Pt[]>;
  width: number;
  height: number;
  /** A ring's centre, which self-loops point away from. */
  centre?: Pt;
}

export interface Sized {
  id: string;
  w: number;
  h: number;
}

/**
 * The layered layout of the whole declared graph (dagre: ranks, crossing-minimised
 * order, straight long chains, bends for edges that span ranks). Laying out every
 * node, shown or not, means revealing more never reorders what's there.
 */
export function layered(nodes: Sized[], edges: EdgeLike[], labels: Record<string, { w: number; h: number }>, dir: "right" | "down", compact: boolean): RawLayout {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  const tight = compact ? 0.6 : 1;
  g.setGraph({ rankdir: dir === "right" ? "LR" : "TB", nodesep: 26 * tight, ranksep: (dir === "right" ? 46 : 34) * tight, edgesep: 14, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) g.setNode(n.id, { width: n.w, height: n.h });
  const drawn = new Set<string>();
  edges.forEach((e) => {
    const id = edgeId(e);
    if (e.from === e.to) return;
    // A two-way pair is laid out once; the second edge is drawn beside the first.
    if (hasReverse(edges, e) && drawn.has(`${e.to}|${e.from}`)) return;
    drawn.add(`${e.from}|${e.to}`);
    const label = labels[id];
    g.setEdge(e.from, e.to, label ? { width: label.w, height: label.h, labelpos: "c" } : {}, id);
  });
  dagre.layout(g);

  const out: RawLayout = { nodes: {}, edges: {}, width: g.graph().width ?? 0, height: g.graph().height ?? 0 };
  for (const n of nodes) {
    const l = g.node(n.id);
    out.nodes[n.id] = { x: l.x ?? 0, y: l.y ?? 0 };
  }
  for (const e of g.edges()) {
    const l = g.edge(e);
    const pts = (l.points ?? []).slice(1, -1);
    out.edges[e.name!] = [out.nodes[e.v]!, ...pts, out.nodes[e.w]!];
  }
  // The second of each pair follows the first, backwards.
  for (const e of edges) {
    const id = edgeId(e);
    if (e.from === e.to || out.edges[id]) continue;
    const twin = edges.find((o) => o.from === e.to && o.to === e.from);
    const path = twin ? out.edges[edgeId(twin)] : undefined;
    if (path) out.edges[id] = path.slice().reverse();
  }
  return out;
}
