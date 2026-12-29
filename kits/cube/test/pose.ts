import { SPOTS, type Vec } from "../src/model/cube.ts";

/** Where the cube is: turned by `turn` (rows of a rotation), its middle at x,y (share of the width from the centre), `far` cube-units away, through a lens this much longer than usual. */
export interface Pose { turn: [Vec, Vec, Vec]; x: number; y: number; far: number; lens: number }

/** Webcams see roughly 60° across. */
export const FOCAL = 0.87;
/** What can be read at once: three sides round a corner, or one side held flat to the camera. */
export type Kind = "corner" | "side";
/** The three sides that meet at the corner held to the camera: U, R and F, 27 squares. */
export const SEEN = SPOTS.slice(0, 27);

const mul = (a: Pose["turn"], b: Pose["turn"]): Pose["turn"] => a.map((r) => [0, 1, 2].map((c) => r[0] * b[0][c]! + r[1] * b[1][c]! + r[2] * b[2][c]!) as Vec) as Pose["turn"];
export function about(axis: 0 | 1 | 2, angle: number): Pose["turn"] {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
  if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}
/** A corner straight at the camera, one side on top: the outline the learner is asked to match. */
export const FACING: Pose["turn"] = mul(about(0, Math.atan(1 / Math.SQRT2)), about(1, -Math.PI / 4));
export const guide = (far = 9, lens = 1): Pose => ({ turn: FACING, x: 0, y: 0, far, lens });

/** Turned a little further as the camera sees it: sideways, up and down, and around the line of sight. */
export function nudge(p: Pose, rx: number, ry: number, rz: number, dx: number, dy: number, zoom: number, lens = 1): Pose {
  return { turn: mul(about(2, rz), mul(about(1, ry), mul(about(0, rx), p.turn))), x: p.x + dx, y: p.y + dy, far: Math.max(3.4, p.far * zoom * lens), lens: Math.min(4.5, Math.max(0.7, p.lens * lens)) };
}

/** The same cube slid along one of its own directions, in squares. */
export function slide(p: Pose, axis: 0 | 1 | 2, by: number): Pose {
  const f = FOCAL * p.lens;
  const far = Math.max(3.4, p.far - p.turn[2][axis] * by);
  return { ...p, far, x: (((p.x * p.far) / f + p.turn[0][axis] * by) * f) / far, y: (((p.y * p.far) / f - p.turn[1][axis] * by) * f) / far };
}

/** A point on the cube (its half-width is 1.5) to pixels. */
export function project(p: Pose, [x, y, z]: Vec, width: number, height: number): [number, number] {
  const [a, b, c] = p.turn;
  const depth = p.far - (c[0] * x + c[1] * y + c[2] * z);
  const k = (FOCAL * p.lens * width) / depth;
  const off = p.far / (FOCAL * p.lens);
  return [width * 0.5 + k * (p.x * off + a[0] * x + a[1] * y + a[2] * z), height * 0.5 + k * (p.y * off - (b[0] * x + b[1] * y + b[2] * z))];
}

/** Every side being read is seen well enough, none edge-on. */
export function square(p: Pose, kind: Kind = "corner"): boolean {
  // From the middle of each side towards the camera, against the way the side faces.
  const eye = [0, 1, 2].map((k) => -p.turn[0][k]! * (p.x / (FOCAL * p.lens)) * p.far + p.turn[1][k]! * (p.y / (FOCAL * p.lens)) * p.far + p.turn[2][k]! * p.far);
  const facing = (k: number) => (eye[k]! - 1.5) / Math.hypot(...eye.map((v, j) => (j === k ? v - 1.5 : v)));
  return kind === "side" ? facing(2) > 0.62 : facing(0) > 0.24 && facing(1) > 0.24 && facing(2) > 0.24;
}

/** Two directions along each side, for stepping across a square. */
const ALONG = SEEN.map((s) => (s.out[0] ? ([[0, 0, 1], [0, 1, 0]] as Vec[]) : s.out[1] ? ([[1, 0, 0], [0, 0, 1]] as Vec[]) : ([[1, 0, 0], [0, 1, 0]] as Vec[])));
/** A point on square i, u and v from its middle in square-widths. */
export function onSquare(i: number, u: number, v: number): Vec {
  const { at, out } = SEEN[i]!;
  const [a, b] = ALONG[i]!;
  return [0, 1, 2].map((k) => (out[k] ? out[k]! * 1.5 : at[k]!) + a![k]! * u + b![k]! * v) as Vec;
}
export const corners = (i: number, r = 0.5): Vec[] => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => onSquare(i, u!, v!));

/** How far apart two poses are, in square-widths on the picture at most. */
export function drift(a: Pose, b: Pose): number {
  let most = 0;
  for (const i of [0, 2, 6, 11, 15, 17, 24, 26]) {
    const [p, q] = [project(a, onSquare(i, 0, 0), 1, 1), project(b, onSquare(i, 0, 0), 1, 1)];
    most = Math.max(most, Math.hypot(p[0] - q[0], p[1] - q[1]) / ((FOCAL * a.lens) / a.far));
  }
  return most;
}

/** Pairs of squares that touch, on one side or across an edge between two. */
export const NEIGHBOURS: [number, number][] = [];
for (let i = 0; i < 27; i++) for (let j = i + 1; j < 27; j++) {
  const [a, b] = [SEEN[i]!, SEEN[j]!];
  const gap = Math.abs(a.at[0] - b.at[0]) + Math.abs(a.at[1] - b.at[1]) + Math.abs(a.at[2] - b.at[2]);
  if ((a.face === b.face && gap === 1) || (a.face !== b.face && gap === 0)) NEIGHBOURS.push([i, j]);
}
