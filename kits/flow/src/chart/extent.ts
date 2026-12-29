import { length, pointAt, type Pt } from "./geometry.ts";
import { edgeId, type EdgeLike } from "./graph.ts";

export interface Bounds {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** How far edge words can sit from the line (beside a twin, clear of a click handle). */
const WORD_SPREAD = 10;
/** How far a self-loop and its words reach beyond the node's outline. */
const LOOP_REACH = 46;

interface ExtentInput {
  /** Node centres and natural sizes. */
  at: Record<string, Pt>;
  size: Record<string, { w: number; h: number }>;
  /** Edge paths, centre to centre. */
  paths: Record<string, Pt[]>;
  edges: EdgeLike[];
  /** Words on each edge, measured. */
  words: Record<string, { w: number; h: number }>;
  /** Where self-loops point from: the ring's centre, or a direction ("right" loops go up, "down" go left). */
  loops: Pt | "right" | "down";
}

/**
 * Everything the given nodes draw, in layout units: their boxes, the edges between
 * them (a ring's arcs bulge past its boxes), each edge's words and any self-loop.
 * The camera frames this, so nothing a shown node brings leaves the panel.
 */
export function extentOf(ids: Iterable<string>, f: ExtentInput): Bounds {
  const shown = new Set(ids);
  const b: Bounds = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  const add = (x: number, y: number, hw = 0, hh = 0) => {
    b.x0 = Math.min(b.x0, x - hw);
    b.x1 = Math.max(b.x1, x + hw);
    b.y0 = Math.min(b.y0, y - hh);
    b.y1 = Math.max(b.y1, y + hh);
  };
  for (const id of shown) {
    const p = f.at[id];
    const s = f.size[id];
    if (p && s) add(p.x, p.y, s.w / 2, s.h / 2);
  }
  for (const e of f.edges) {
    if (!shown.has(e.from) || !shown.has(e.to)) continue;
    const id = edgeId(e);
    const words = f.words[id];
    if (e.from === e.to) {
      const p = f.at[e.from]!;
      const s = f.size[e.from]!;
      const a = f.loops === "right" ? -Math.PI / 2 : f.loops === "down" ? 0 : Math.atan2(p.y - f.loops.y, p.x - f.loops.x);
      const reach = Math.abs(Math.cos(a)) * (s.w / 2) + Math.abs(Math.sin(a)) * (s.h / 2) + LOOP_REACH;
      add(p.x + Math.cos(a) * reach, p.y + Math.sin(a) * reach, (words?.w ?? 28) / 2, 10);
      continue;
    }
    const path = f.paths[id];
    if (!path?.length) continue;
    for (const q of path) add(q.x, q.y);
    if (words) {
      const mid = pointAt(path, length(path) / 2);
      add(mid.x, mid.y, words.w / 2 + WORD_SPREAD, words.h / 2 + WORD_SPREAD);
    }
  }
  return b;
}
