import { dotsOf, pathOf, spacing, type Blend } from "./moment.ts";
import type { Mapper } from "./view.ts";

/**
 * Where bodies have been and will go, as px paths: a trail that fades with
 * age, strobe dots every 0.1 s, and dashed paths for what isn't this run
 * (the run ahead, the ghost, kept runs). All read from the run, so they rewind.
 */

/** Trails show the last this-many seconds. */
export const TRAIL_S = 3;
const CHUNKS = 5;

/** A path in px: its SVG `d`, and its points (x, y, x, y, …) for labels to keep off. */
export interface Line {
  d: string;
  pts: number[];
}

export interface Chunk extends Line {
  opacity: number;
}

export function lineD(points: [number, number][], m: Mapper): Line {
  let d = "";
  const pts: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const x = m.px(points[i]![0]);
    const y = m.py(points[i]![1]);
    pts.push(x, y);
    d += `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return { d, pts };
}

/** A trail from t − 3 s to t in a few pieces, older pieces fainter. */
export function trailChunks(r: Blend, id: string, t: number, m: Mapper): Chunk[] {
  const t0 = Math.max(0, t - TRAIL_S);
  if (t - t0 < 1e-6) return [];
  const out: Chunk[] = [];
  for (let c = 0; c < CHUNKS; c++) {
    const a = t0 + ((t - t0) * c) / CHUNKS;
    const b = t0 + ((t - t0) * (c + 1)) / CHUNKS;
    const age = (t - b) / TRAIL_S;
    out.push({ ...lineD(pathOf(r, id, a, b, spacing(b - a, 40)), m), opacity: 0.85 * (1 - age) + 0.1 });
  }
  return out;
}

export interface Dot {
  key: number;
  x: number;
  y: number;
  opacity: number;
}

/** Strobe dots every 0.1 s, fading out over 3 s. */
export function strobe(r: Blend, id: string, t: number, m: Mapper): Dot[] {
  return dotsOf(r, id, t, t - TRAIL_S).map((p) => ({ key: Math.round(p.t * 10), x: m.px(p.x), y: m.py(p.y), opacity: Math.max(0.15, 1 - (t - p.t) / TRAIL_S) }));
}

/** The whole path from `from` to `to`, about 160 points (on a grid set by `span`, so it holds still while `from` moves). */
export function wholePath(r: Blend, id: string, from: number, to: number, m: Mapper, span = to - from): Line {
  return to > from ? lineD(pathOf(r, id, from, to, spacing(span, 160)), m) : { d: "", pts: [] };
}

/**
 * Where a dashed path should stop: at `to`, or once the body has gone right round its planet
 * from `from` (360°), so an orbit is drawn as one closed loop rather than lap on lap, each a
 * little off the last.
 */
export function lapEnd(r: Blend, id: string, centre: { x: number; y: number } | undefined, from: number, to: number): number {
  if (!centre || to <= from) return to;
  const every = spacing(to - from, 480);
  const pts = pathOf(r, id, from, to, every);
  // The times of those points: both ends, and the grid between (pathOf).
  const times = [from];
  for (let k = Math.floor(from / every + 1e-9) + 1; k * every < to - 1e-9; k++) times.push(k * every);
  times.push(to);
  let turned = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = [pts[i - 1]![0] - centre.x, pts[i - 1]![1] - centre.y];
    const [bx, by] = [pts[i]![0] - centre.x, pts[i]![1] - centre.y];
    const step = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
    if (turned + step >= 2 * Math.PI) return times[i - 1]! + (times[i]! - times[i - 1]!) * ((2 * Math.PI - turned) / (step || 1));
    turned += step;
  }
  return to;
}

/** How long a path is on screen from `from` to `to`, px: what a dashed path that starts at `to` offsets its dashes by, so they stay put in the world. */
export function pathPx(r: Blend, id: string, from: number, to: number, m: Mapper, span: number): number {
  if (to <= from) return 0;
  const pts = pathOf(r, id, from, to, spacing(span, 160));
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]) * m.k;
  return len;
}
