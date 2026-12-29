/**
 * 2D affine maps, [a, b, c, d, e, f] as in SVG: x' = a·x + c·y + e, y' = b·x + d·y + f.
 * Sketch only ever builds similarities (move, turn, uniform scale, the yUp flip), so
 * circles stay circles and a single scale factor describes the whole map.
 */
export type Mat = readonly [number, number, number, number, number, number];
export type XY = { x: number; y: number };

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
export const scaling = (k: number): Mat => [k, 0, 0, k, 0, 0];

/** Turns by `deg` in the drawing's own units: clockwise on screen with y down, anticlockwise once flipped for yUp. */
export function rotation(deg: number): Mat {
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [c, s, -s, c, 0, 0];
}

/** Turns by `deg` about the point (x, y). */
export const rotateAbout = (deg: number, x: number, y: number): Mat => (deg ? mul(translate(x, y), mul(rotation(deg), translate(-x, -y))) : IDENTITY);

export const apply = (m: Mat, x: number, y: number): XY => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

export function invert(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-12;
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

/** How many px one unit becomes. */
export const scaleOf = (m: Mat) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
/** True when the map mirrors (yUp): angles then run the other way on screen. */
export const flipped = (m: Mat) => m[0] * m[3] - m[1] * m[2] < 0;
/** The on-screen angle (degrees, clockwise from right) of the map's x axis. */
export const angleOf = (m: Mat) => (Math.atan2(m[1], m[0]) * 180) / Math.PI;
