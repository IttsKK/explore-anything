/** Polylines: the curves edges are drawn as, and the paths tokens ride, measured by arc length. */
export interface Pt {
  x: number;
  y: number;
}

export const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Running length at each point. */
export function lengths(p: Pt[]): number[] {
  const out = [0];
  for (let i = 1; i < p.length; i++) out.push(out[i - 1]! + dist(p[i - 1]!, p[i]!));
  return out;
}

export const length = (p: Pt[]): number => lengths(p).at(-1) ?? 0;

/** The point `s` along the line (clamped), with the direction it's heading in radians. */
export function pointAt(p: Pt[], s: number, cum = lengths(p)): Pt & { angle: number } {
  if (p.length === 0) return { x: 0, y: 0, angle: 0 };
  if (p.length === 1) return { ...p[0]!, angle: 0 };
  const total = cum.at(-1)!;
  const d = Math.max(0, Math.min(total, s));
  let i = 1;
  while (i < p.length - 1 && cum[i]! < d) i++;
  const a = p[i - 1]!;
  const b = p[i]!;
  const seg = cum[i]! - cum[i - 1]!;
  const t = seg > 0 ? (d - cum[i - 1]!) / seg : 0;
  return { ...lerp(a, b, t), angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** `n` points evenly spaced along the line, so lines of any shape glide point for point. */
export function resample(p: Pt[], n: number): Pt[] {
  if (p.length === 0) return [];
  const cum = lengths(p);
  const total = cum.at(-1)!;
  return Array.from({ length: n }, (_, i) => {
    const { x, y } = pointAt(p, (total * i) / (n - 1), cum);
    return { x, y };
  });
}

/** The part of the line from length s0 to s1. */
export function slice(p: Pt[], s0: number, s1: number): Pt[] {
  if (p.length < 2 || s1 <= s0) return [];
  const cum = lengths(p);
  const out: Pt[] = [pointAt(p, s0, cum)];
  for (let i = 0; i < p.length; i++) if (cum[i]! > s0 && cum[i]! < s1) out.push(p[i]!);
  out.push(pointAt(p, s1, cum));
  return out.map(({ x, y }) => ({ x, y }));
}

/** A smooth curve through the points (centripetal Catmull–Rom), as a dense polyline. */
export function smooth(points: Pt[], perSegment = 10): Pt[] {
  if (points.length < 3) return points.slice();
  const p = [points[0]!, ...points, points.at(-1)!];
  const out: Pt[] = [points[0]!];
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1]!, p[i]!, p[i + 1]!, p[i + 2]!];
    const t01 = Math.sqrt(dist(p0, p1)) || 1e-4;
    const t12 = Math.sqrt(dist(p1, p2)) || 1e-4;
    const t23 = Math.sqrt(dist(p2, p3)) || 1e-4;
    const m1 = { x: (p2.x - p1.x + t12 * ((p1.x - p0.x) / t01 - (p2.x - p0.x) / (t01 + t12))), y: (p2.y - p1.y + t12 * ((p1.y - p0.y) / t01 - (p2.y - p0.y) / (t01 + t12))) };
    const m2 = { x: (p2.x - p1.x + t12 * ((p3.x - p2.x) / t23 - (p3.x - p1.x) / (t12 + t23))), y: (p2.y - p1.y + t12 * ((p3.y - p2.y) / t23 - (p3.y - p1.y) / (t12 + t23))) };
    for (let k = 1; k <= perSegment; k++) {
      const t = k / perSegment;
      const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
      const h10 = t ** 3 - 2 * t ** 2 + t;
      const h01 = -2 * t ** 3 + 3 * t ** 2;
      const h11 = t ** 3 - t ** 2;
      out.push({ x: h00 * p1.x + h10 * m1.x + h01 * p2.x + h11 * m2.x, y: h00 * p1.y + h10 * m1.y + h01 * p2.y + h11 * m2.y });
    }
  }
  return out;
}

/** The line moved sideways by `d` (positive: to the right of the way it runs, in screen coordinates). */
export function offset(p: Pt[], d: number): Pt[] {
  return p.map((pt, i) => {
    const a = p[Math.max(0, i - 1)]!;
    const b = p[Math.min(p.length - 1, i + 1)]!;
    const len = dist(a, b) || 1;
    return { x: pt.x - ((b.y - a.y) / len) * d, y: pt.y + ((b.x - a.x) / len) * d };
  });
}

/** SVG path data: a smooth curve through the polyline's midpoints, ending on its last point. */
export function toPath(p: Pt[]): string {
  if (p.length === 0) return "";
  const f = (n: number) => n.toFixed(1);
  if (p.length < 3) return `M${f(p[0]!.x)} ${f(p[0]!.y)}` + p.slice(1).map((q) => `L${f(q.x)} ${f(q.y)}`).join("");
  let d = `M${f(p[0]!.x)} ${f(p[0]!.y)}`;
  for (let i = 1; i < p.length - 1; i++) {
    const m = lerp(p[i]!, p[i + 1]!, 0.5);
    d += `Q${f(p[i]!.x)} ${f(p[i]!.y)} ${f(m.x)} ${f(m.y)}`;
  }
  const last = p.at(-1)!;
  return d + `L${f(last.x)} ${f(last.y)}`;
}

/** An arrowhead whose tip is at the end of the line. */
export function arrowHead(p: Pt[], size = 8): string {
  if (p.length < 2) return "";
  const tip = p.at(-1)!;
  const { angle } = pointAt(p, Math.max(0, length(p) - size));
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const back = { x: tip.x - c * size, y: tip.y - s * size };
  const w = size * 0.55;
  const f = (n: number) => n.toFixed(1);
  return `M${f(tip.x)} ${f(tip.y)}L${f(back.x - s * w)} ${f(back.y + c * w)}Q${f(back.x + c * 1.5)} ${f(back.y + s * 1.5)} ${f(back.x + s * w)} ${f(back.y - c * w)}Z`;
}
