import { DT, type Run } from "./run.ts";
import { poseAt, type Pose } from "./sample.ts";

/**
 * Reading a run at a moment while it may be gliding from an older run: every
 * number is the older run's blended into the newer's by `mix`, matched by
 * body id. So a run that changes morphs instead of swapping.
 */
export interface Blend {
  shown: Run;
  from?: Run | undefined;
  mix: number;
}

const index = (run: Run, id: string) => run.setup.bodies.findIndex((b) => b.id === id);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function bodyAt(r: Blend, id: string, t: number): Pose | undefined {
  const i = index(r.shown, id);
  if (i < 0) return undefined;
  const p = poseAt(r.shown, i, t);
  const j = r.from && r.mix < 1 ? index(r.from, id) : -1;
  if (j < 0) return p;
  const q = poseAt(r.from!, j, t);
  const k = r.mix;
  return {
    x: lerp(q.x, p.x, k),
    y: lerp(q.y, p.y, k),
    angle: lerp(q.angle, p.angle, k),
    vx: lerp(q.vx, p.vx, k),
    vy: lerp(q.vy, p.vy, k),
    normal: [lerp(q.normal[0], p.normal[0], k), lerp(q.normal[1], p.normal[1], k)],
    friction: [lerp(q.friction[0], p.friction[0], k), lerp(q.friction[1], p.friction[1], k)],
  };
}

/** Just where a body is at t, blended like `bodyAt`: cheap enough for whole paths. Body index `i` in shown, `j` in from (or −1). */
function xyAt(r: Blend, i: number, j: number, t: number): [number, number] {
  const f = Math.max(0, t) / DT;
  const f0 = Math.floor(f);
  const k = Math.min(1, f - f0);
  const read = (run: Run, b: number, field: number) => lerp(run.at(f0, b, field), run.at(f0 + 1, b, field), k);
  const x = read(r.shown, i, 0);
  const y = read(r.shown, i, 1);
  if (j < 0) return [x, y];
  return [lerp(read(r.from!, j, 0), x, r.mix), lerp(read(r.from!, j, 1), y, r.mix)];
}

const indices = (r: Blend, id: string): [number, number] => {
  const i = index(r.shown, id);
  return [i, i >= 0 && r.from && r.mix < 1 ? index(r.from, id) : -1];
};

/**
 * Points of a body's path from t0 to t1, in metres: both ends exactly, and between them every
 * multiple of `every` seconds. The points sit on a fixed grid of times, not one counted from t0,
 * so a path that starts at a moving moment (the path ahead) keeps the same corners as it shortens.
 */
export function pathOf(r: Blend, id: string, t0: number, t1: number, every: number): [number, number][] {
  const out: [number, number][] = [];
  if (t1 < t0) return out;
  const [i, j] = indices(r, id);
  if (i < 0) return out;
  out.push(xyAt(r, i, j, t0));
  for (let s = Math.floor(t0 / every + 1e-9) + 1; s * every < t1 - 1e-9; s++) out.push(xyAt(r, i, j, s * every));
  out.push(xyAt(r, i, j, t1));
  return out;
}

/** Strobe dots: where a body was every `every` seconds up to t (and no earlier than `since`). */
export function dotsOf(r: Blend, id: string, t: number, since: number, every = 0.1): { t: number; x: number; y: number }[] {
  const out: { t: number; x: number; y: number }[] = [];
  const [i, j] = indices(r, id);
  if (i < 0) return out;
  const first = Math.max(0, Math.ceil(since / every - 1e-9));
  for (let s = first; s * every <= t + 1e-9; s++) {
    const [x, y] = xyAt(r, i, j, s * every);
    out.push({ t: s * every, x, y });
  }
  return out;
}

/**
 * A sensible spacing for path points: about `count` points over the span, never finer than a step.
 * It's a step times a power of two, so as a span shrinks the grid only ever splits in half and
 * the corners it had stay put.
 */
export const spacing = (span: number, count: number) => DT * 2 ** Math.max(0, Math.ceil(Math.log2(Math.max(DT, span / count) / DT) - 1e-9));
