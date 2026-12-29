import type { VectorsState } from "./spec.ts";

export const angleOf = (x: number, y: number) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

export function sumOf(state: VectorsState): { x: number; y: number } {
  return state.vectors.reduce((s, v) => ({ x: s.x + v.x, y: s.y + v.y }), { x: 0, y: 0 });
}

export function measure(state: VectorsState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of state.vectors) {
    out[`vectors.${v.id}.x`] = v.x;
    out[`vectors.${v.id}.y`] = v.y;
    out[`vectors.${v.id}.length`] = Math.hypot(v.x, v.y);
    out[`vectors.${v.id}.angle`] = angleOf(v.x, v.y);
  }
  const s = sumOf(state);
  out["sum.x"] = s.x;
  out["sum.y"] = s.y;
  const m = state.matrix;
  if (m) {
    Object.assign(out, { "matrix.a": m.a, "matrix.b": m.b, "matrix.c": m.c, "matrix.d": m.d, "matrix.det": m.a * m.d - m.b * m.c });
  }
  return out;
}

export type Pair = [number, number];

/** The integer grid from −n to n as line ends, before any matrix is applied. */
export function gridLines(n: number): [Pair, Pair][] {
  const lines: [Pair, Pair][] = [];
  for (let k = -n; k <= n; k++) {
    lines.push([[k, -n], [k, n]]);
    lines.push([[-n, k], [n, k]]);
  }
  return lines;
}

/** Applies [[a, b], [c, d]] to a point. */
export const transform = (m: { a: number; b: number; c: number; d: number }, [x, y]: Pair): Pair => [m.a * x + m.b * y, m.c * x + m.d * y];
