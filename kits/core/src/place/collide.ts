/** Pixel geometry for label placement: boxes, and how much of a line runs through one. */

export interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}

export const rectAt = (cx: number, cy: number, w: number, h: number, pad = 0): Rect => ({ l: cx - w / 2 - pad, t: cy - h / 2 - pad, r: cx + w / 2 + pad, b: cy + h / 2 + pad });

/** How long a stretch of the segment a→b lies inside the rectangle (Liang–Barsky clipping). */
export function clippedLength(ax: number, ay: number, bx: number, by: number, r: Rect): number {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, ax - r.l],
    [dx, r.r - ax],
    [-dy, ay - r.t],
    [dy, r.b - ay],
  ];
  for (const [p, q] of edges) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return 0;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return 0;
  }
  return (t1 - t0) * Math.hypot(dx, dy);
}

export function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
  const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Distance from a point to a rectangle (0 inside). */
export function distanceTo(x: number, y: number, r: Rect): number {
  const dx = Math.max(r.l - x, 0, x - r.r);
  const dy = Math.max(r.t - y, 0, y - r.b);
  return Math.hypot(dx, dy);
}
