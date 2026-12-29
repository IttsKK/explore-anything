export interface XY {
  x: number;
  y: number;
}

export const distance = (a: XY, b: XY) => Math.hypot(b.x - a.x, b.y - a.y);

/** The angle at `at` between rays to `from` and `to`, in degrees, 0–180. */
export function angleDeg(at: XY, from: XY, to: XY): number {
  const a1 = Math.atan2(from.y - at.y, from.x - at.x);
  const a2 = Math.atan2(to.y - at.y, to.x - at.x);
  let d = Math.abs(a1 - a2);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return (d * 180) / Math.PI;
}

/** Shoelace area, always positive. */
export function polygonArea(pts: XY[]): number {
  let s = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    s += p.x * q.y - q.x * p.y;
  });
  return Math.abs(s) / 2;
}
