import { at, type Map3 } from "./grid.ts";

/**
 * A cube held in front of the camera: where its middle is, and which way its sides point. Sizes are in
 * squares, so a side is 3 wide. x goes right, y down, z away from the camera.
 */
export type V3 = [number, number, number];
export interface Pose {
  /** Three of its directions: across, down, and in, each a unit long. */
  axes: [V3, V3, V3];
  mid: V3;
}
/** What the camera does to a place: how long its lens is, and the middle of the picture, in pixels. */
export interface Lens { f: number; x: number; y: number }

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const unit = (a: V3): V3 => times(a, 1 / Math.hypot(...a));

/** The way out of each side: the one towards the camera, the one away, then right, left, bottom, top. Written as [axis, sign]. */
export type Out = readonly [axis: 0 | 1 | 2, sign: 1 | -1];
export const OUTS: readonly Out[] = [[2, -1], [2, 1], [0, 1], [0, -1], [1, 1], [1, -1]];
export const outOf = (p: Pose, [a, s]: Out): V3 => times(p.axes[a], s);
export const seen = (p: Pose, l: Lens, v: V3): [number, number] => { const [x, y, z] = v; return [l.x + (l.f * x) / z, l.y + (l.f * y) / z]; };

/** How squarely a side faces the camera: 1 straight on, 0 edge on, less when it's round the back. */
export function facing(p: Pose, o: Out): number { const n = outOf(p, o); return -dot(n, unit(plus(p.mid, n, 1.5))); }

/** A side's own across and down, as the camera sees it: across is the one that goes most to the right. */
export function sideAxes(p: Pose, o: Out): [V3, V3] {
  const n = outOf(p, o);
  const others = [p.axes[(o[0] + 1) % 3]!, p.axes[(o[0] + 2) % 3]!];
  const c = plus(p.mid, n, 1.5);
  // As it lands in the picture, so it agrees with how a side found by itself is read.
  const flat = (v: V3) => { const d: [number, number] = [(v[0] * c[2] - c[0] * v[2]), (v[1] * c[2] - c[1] * v[2])]; return d[0] / Math.hypot(...d); };
  const all = [others[0]!, others[1]!, times(others[0]!, -1), times(others[1]!, -1)];
  // Across, then down, turns the way a clock does when seen from outside: in is where they point.
  const x = all.sort((a, b) => flat(b) - flat(a))[0]!;
  return [x, cross(times(n, -1), x)];
}
/** Where a side's squares are in the picture. */
export function mapOf(p: Pose, l: Lens, o: Out, [x, y] = sideAxes(p, o)): Map3 {
  const c = plus(p.mid, outOf(p, o), 1.5);
  const row = (k: 0 | 1, m: number) => [(l.f * x[k] + m * x[2]) / c[2], (l.f * y[k] + m * y[2]) / c[2], (l.f * c[k] + m * c[2]) / c[2]];
  return [...row(0, l.x), ...row(1, l.y), x[2] / c[2], y[2] / c[2]];
}

/** The cube that has a side just here in the picture. Seen straight on, which way it leans is a guess. */
export function poseOf(m: Map3, l: Lens): Pose | undefined {
  const col = (k: number, w: number): V3 => [(m[k]! - l.x * w) / l.f, (m[k + 3]! - l.y * w) / l.f, w];
  const [a, b, c] = [col(0, m[6]!), col(1, m[7]!), col(2, 1)];
  const size = Math.sqrt(Math.hypot(...a) * Math.hypot(...b));
  if (!(size > 1e-9)) return undefined;
  // As near as can be to a real square corner: share out what's wrong between the two.
  const [p, q] = [unit(a), unit(b)];
  const [s, d] = [unit(plus(p, q)), unit(plus(p, q, -1))];
  const k = Math.SQRT1_2;
  const x = plus(times(s, k), d, k);
  const y = plus(times(s, k), d, -k);
  const z = cross(x, y);
  return { axes: [x, y, z], mid: plus(times(c, 1 / size), z, 1.5) };
}

/** Turned by this much about each axis of the picture. */
export function turned(p: Pose, w: V3): Pose {
  const a = Math.hypot(...w);
  if (a < 1e-9) return p;
  const k = times(w, 1 / a);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const spin = (v: V3): V3 => plus(plus(times(v, c), cross(k, v), s), k, dot(k, v) * (1 - c));
  const x = unit(spin(p.axes[0]));
  const y0 = spin(p.axes[1]);
  const y = unit(plus(y0, x, -dot(x, y0)));
  return { axes: [x, y, cross(x, y)], mid: p.mid };
}

/** Somewhere on the cube, counted along its own three directions, and where it was found in the picture. */
export interface Point { on: V3; x: number; y: number; w: number }
export const place = (p: Pose, on: V3): V3 => plus(plus(plus(p.mid, p.axes[0], on[0]), p.axes[1], on[1]), p.axes[2], on[2]);

/** Moves the cube to where its points were found. `was`, if given, holds it back from leaning about on thin evidence. */
export function settle(from: Pose, l: Lens, points: Point[], was?: Pose, rounds = 4): Pose {
  let p = from;
  for (let round = 0; round < rounds; round++) {
    const A = Array.from({ length: 6 }, () => new Float64Array(7));
    const scale = p.mid[2] / l.f; // Misses in squares, whatever the size in the picture.
    const add = (row: number[], v: number, k: number) => { for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) A[i]![j]! += k * row[i]! * row[j]!; A[i]![6]! += k * row[i]! * v; } };
    for (const q of points) {
      const v = place(p, q.on);
      const r = plus(v, p.mid, -1);
      const [u, t] = seen(p, l, v);
      const [du, dt] = [(q.x - u) * scale, (q.y - t) * scale];
      const k = q.w / (1 + ((du * du + dt * dt) / 0.03));
      const z = l.f / v[2] * scale;
      // How the picture moves for a small turn about each axis, then a small step along each.
      const gx = (d: V3) => z * (d[0] - (v[0] / v[2]) * d[2]);
      const gy = (d: V3) => z * (d[1] - (v[1] / v[2]) * d[2]);
      const moves: V3[] = [[0, -r[2], r[1]], [r[2], 0, -r[0]], [-r[1], r[0], 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
      add(moves.map(gx), du, k);
      add(moves.map(gy), dt, k);
    }
    if (was) {
      const back = plus(plus(cross(p.axes[0], was.axes[0]), cross(p.axes[1], was.axes[1])), cross(p.axes[2], was.axes[2]));
      for (let i = 0; i < 3; i++) { A[i]![i]! += LAG; A[i]![6]! += LAG * back[i]! * 0.5; }
      A[5]![5]! += LAG * 0.02; A[5]![6]! += LAG * 0.02 * (was.mid[2] - p.mid[2]);
    }
    for (let i = 0; i < 6; i++) A[i]![i]! += 1e-4;
    const step = solve(A);
    if (!step) return p;
    const big = Math.hypot(step[0]!, step[1]!, step[2]!);
    const ease = big > 0.5 ? 0.5 / big : 1;
    p = turned(p, [step[0]! * ease, step[1]! * ease, step[2]! * ease]);
    p = { axes: p.axes, mid: plus(p.mid, [step[3]!, step[4]!, step[5]!]) };
    if (!(p.mid[2] > 3)) return from;
  }
  return p;
}
const LAG = 0.35;
function solve(A: Float64Array[]): number[] | undefined {
  const n = A.length;
  for (let i = 0; i < n; i++) {
    let top = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r]![i]!) > Math.abs(A[top]![i]!)) top = r;
    if (Math.abs(A[top]![i]!) < 1e-12) return undefined;
    [A[i], A[top]] = [A[top]!, A[i]!];
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r]![i]! / A[i]![i]!; if (f) for (let c = i; c <= n; c++) A[r]![c]! -= f * A[i]![c]!; }
  }
  return A.map((r, i) => r[n]! / r[i]!);
}

/** The 24 ways a cube can be held and look the same, as which old direction each new one is. */
const WAYS = ((): Out[][] => {
  const out: Out[][] = [];
  for (const a of [0, 1, 2] as const) for (const s of [1, -1] as const) for (const b of [0, 1, 2] as const) for (const t of [1, -1] as const) {
    if (a === b) continue;
    const c = (3 - a - b) as 0 | 1 | 2;
    out.push([[a, s], [b, t], [c, ((b - a + 3) % 3 === 1 ? s * t : -s * t) as 1 | -1]]);
  }
  return out;
})();
/** The same cube in the same place, its directions named so they're nearest to how they were. And how far it has turned, in radians. */
export function like(p: Pose, was: Pose): { pose: Pose; angle: number } {
  let best = { score: -9, way: WAYS[0]! };
  for (const way of WAYS) { const score = way.reduce((n, o, i) => n + dot(outOf(p, o), was.axes[i]!), 0); if (score > best.score) best = { score, way }; }
  const axes = best.way.map((o) => outOf(p, o)) as [V3, V3, V3];
  return { pose: { axes, mid: p.mid }, angle: Math.acos(Math.max(-1, Math.min(1, (best.score - 1) / 2))) };
}


/** Which side of `p` one found by itself is, and where its squares sit on the cube. Nothing if it leans some other way or is elsewhere. */
export function onto(p: Pose, l: Lens, map: Map3, slack = 0.6): { out: Out; points: Point[] } | undefined {
  const mine = poseOf(map, l);
  if (!mine) return undefined;
  const { pose, angle } = like(mine, p);
  if (angle > slack) return undefined;
  const toMe = times(mine.axes[2], -1);
  const out = OUTS.find((o) => dot(outOf(pose, o), toMe) > 0.9)!;
  const [x, y] = [mine.axes[0], mine.axes[1]].map((v): V3 => [dot(v, pose.axes[0]), dot(v, pose.axes[1]), dot(v, pose.axes[2])].map(Math.round) as V3);
  const n: V3 = [0, 0, 0];
  n[out[0]] = out[1] * 1.5;
  const points: Point[] = [];
  for (const v of [-1, 0, 1]) for (const u of [-1, 0, 1]) { const [px, py] = at(map, u, v); points.push({ on: plus(plus(n, x!, u), y!, v), x: px, y: py, w: 1 }); }
  // It has to be where that side of the cube is, not a square's worth away.
  const c = seen(p, l, place(p, n));
  if (Math.hypot(c[0] - map[2]!, c[1] - map[5]!) * p.mid[2] / l.f > 1.1) return undefined;
  return { out, points };
}
/** Part of the way from one to the other, for drawing it smoothly. */
export function blend(a: Pose, b: Pose, k: number): Pose {
  const mix = (p: V3, q: V3) => plus(times(p, 1 - k), q, k);
  if (b.axes.reduce((n, v, i) => n + dot(v, a.axes[i]!), 0) < 2) return b;
  const x = unit(mix(a.axes[0], b.axes[0]));
  const y0 = mix(a.axes[1], b.axes[1]);
  const y = unit(plus(y0, x, -dot(x, y0)));
  return { axes: [x, y, cross(x, y)], mid: mix(a.mid, b.mid) };
}
