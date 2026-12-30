import type { Setup } from "./setup.ts";
import { fitBounds, type Mapper } from "./view.ts";

/**
 * Where the scene and its time graph go in a panel w × h (px). The graph sits
 * under the scene, or beside it when that draws the scene noticeably bigger: a
 * tall scene (a drop from a height) in a wide panel. The choice depends only on
 * the panel and the setup's shape, so it holds still while a run plays or
 * glides. Below MIN_GRAPH_H the graph stands beside or
 * hides, before the scene shrinks.
 */

export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

export interface Areas {
  /** The whole scene's area, edge to edge (the ground band fills it). */
  scene: Box;
  /** Where the world is drawn inside it: the scene less a margin. */
  inner: Box;
  /** The graph's area, if there is one. */
  graph: Box | undefined;
  /** "under" or "beside": which way the graph sits. */
  side: boolean;
}

const UNDER = 0.36;
const BESIDE = 0.42;
const MIN_GRAPH_H = 300;
const MIN_BESIDE_W = 440;
const MIN_BESIDE_H = 170;
/** In a short panel, how much of its size the scene must keep for a graph to stand beside it. */
const KEEP = 0.85;
/** How much bigger beside must draw the scene before it's chosen. */
const GAIN = 1.25;

/** `aspect` is the setup's width over height in metres (what the scene must show). */
export function areasFor(w: number, h: number, graph: boolean, aspect: number, pad: number): Areas {
  const whole = { l: 0, t: 0, r: w, b: h };
  const shrink = (b: Box): Box => ({ l: b.l + pad, t: b.t + pad, r: b.r - pad, b: b.b - pad });
  const a = Math.max(0.05, aspect);
  const scaleOf = (sw: number, sh: number) => Math.min(sw / a, sh);
  // Too short for a graph underneath: beside still works, where the scene keeps nearly all its size.
  const short = h < MIN_GRAPH_H;
  const roomBeside = w >= MIN_BESIDE_W && h >= MIN_BESIDE_H && scaleOf(w - Math.round(w * BESIDE) - 2 * pad, h - 2 * pad) >= KEEP * scaleOf(w - 2 * pad, h - 2 * pad);
  if (!graph || (short && !roomBeside)) return { scene: whole, inner: shrink(whole), graph: undefined, side: false };
  const underH = Math.round(h * UNDER);
  const besideW = Math.round(w * BESIDE);
  const under = scaleOf(w - 2 * pad, h - underH - 2 * pad);
  const beside = scaleOf(w - besideW - 2 * pad, h - 2 * pad);
  if (short || (w >= MIN_BESIDE_W && beside > under * GAIN)) {
    const scene = { l: 0, t: 0, r: w - besideW, b: h };
    return { scene, inner: shrink(scene), graph: { l: w - besideW + pad, t: pad, r: w - pad, b: h - 4 }, side: true };
  }
  const scene = { l: 0, t: 0, r: w, b: h - underH };
  return { scene, inner: shrink(scene), graph: { l: pad, t: h - underH + 6, r: w - pad, b: h - 4 }, side: false };
}

/** The setup's width over height in metres: a written view's, or what fitting the setup would show. */
export function aspectOf(setup: Setup, view: { x: [number, number]; y: [number, number] } | null | undefined, until: number): number {
  if (view) return Math.abs(view.x[1] - view.x[0]) / (Math.abs(view.y[1] - view.y[0]) || 1);
  const bx = fitBounds(setup, [], until);
  return (bx.r - bx.l || 1) / (bx.t - bx.b || 1);
}

/** Beside the scene, a graph of heights (all `.height`, or all `.y`) can share its vertical scale: 0 at `base` px, `k` px per metre. */
export function levelFor(setup: Setup, plot: { of: string }[], m: Mapper): { base: number; k: number } | undefined {
  if (setup.attractors.length) return undefined;
  const measures = plot.map((p) => p.of.split(".").at(-1));
  const base = measures.every((x) => x === "height") && setup.ground ? setup.ground.y : measures.every((x) => x === "y") ? 0 : undefined;
  return base === undefined ? undefined : { base: m.py(base), k: m.k };
}
