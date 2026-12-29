import { curveCatmullRom, curveCatmullRomClosed, curveLinear, curveLinearClosed, line } from "d3-shape";
import type { XY } from "./matrix.ts";

/**
 * Outlines through a list of points: straight or smooth (centripetal Catmull-Rom from
 * d3-shape, which passes through every point and never loops on uneven spacing), open
 * or closed. Gives the SVG path and a dense polyline of the same curve, for labels to
 * keep off and for morphing one outline into another.
 */

type Seg = { from: XY; c1?: XY; c2?: XY; to: XY };

/** A d3 path context that keeps the segments instead of writing a string. */
class Recorder {
  segs: Seg[] = [];
  private at: XY = { x: 0, y: 0 };
  private start: XY = { x: 0, y: 0 };
  moveTo(x: number, y: number) {
    this.at = this.start = { x, y };
  }
  lineTo(x: number, y: number) {
    this.segs.push({ from: this.at, to: (this.at = { x, y }) });
  }
  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    this.segs.push({ from: this.at, c1: { x: x1, y: y1 }, c2: { x: x2, y: y2 }, to: (this.at = { x, y }) });
  }
  closePath() {
    if (Math.hypot(this.at.x - this.start.x, this.at.y - this.start.y) > 1e-9) this.lineTo(this.start.x, this.start.y);
  }
  // d3 only calls the above for these curves; the rest of CanvasPathMethods isn't needed.
  quadraticCurveTo() {}
  arc() {}
  arcTo() {}
  rect() {}
}

export interface Outline {
  d: string;
  /** The curve as a polyline, ends included, about every `step` px. */
  dense: XY[];
  /** Direction of travel at the start and the end (unit vectors), for arrowheads. */
  startDir: XY;
  endDir: XY;
}

const f = (n: number) => (Math.round(n * 100) / 100).toString();

export function outline(points: XY[], smooth: boolean, closed: boolean, step = 4): Outline {
  const pts = dedupe(points);
  const curve = smooth ? (closed ? curveCatmullRomClosed.alpha(0.5) : curveCatmullRom.alpha(0.5)) : closed ? curveLinearClosed : curveLinear;
  const rec = new Recorder();
  line<XY>()
    .x((p) => p.x)
    .y((p) => p.y)
    .curve(curve)
    .context(rec as unknown as CanvasRenderingContext2D)(pts);
  const segs = rec.segs;
  if (!segs.length) return { d: "", dense: pts.slice(0, 1), startDir: { x: 1, y: 0 }, endDir: { x: 1, y: 0 } };
  let d = `M${f(segs[0]!.from.x)},${f(segs[0]!.from.y)}`;
  const dense: XY[] = [segs[0]!.from];
  for (const s of segs) {
    if (s.c1 && s.c2) {
      d += `C${f(s.c1.x)},${f(s.c1.y)},${f(s.c2.x)},${f(s.c2.y)},${f(s.to.x)},${f(s.to.y)}`;
      const n = Math.max(2, Math.ceil(approxLength(s) / step));
      for (let i = 1; i <= n; i++) dense.push(bezier(s, i / n));
    } else {
      d += `L${f(s.to.x)},${f(s.to.y)}`;
      dense.push(s.to);
    }
  }
  if (closed) d += "Z";
  return { d, dense, startDir: direction(segs[0]!, 0), endDir: direction(segs.at(-1)!, 1) };
}

function dedupe(points: XY[]): XY[] {
  return points.filter((p, i) => Number.isFinite(p.x) && Number.isFinite(p.y) && (i === 0 || Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y) > 1e-6));
}

const approxLength = (s: Seg) => (s.c1 && s.c2 ? dist(s.from, s.c1) + dist(s.c1, s.c2) + dist(s.c2, s.to) : dist(s.from, s.to));
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

function bezier(s: Seg, t: number): XY {
  const u = 1 - t;
  const [a, b, c, d] = [s.from, s.c1!, s.c2!, s.to];
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
  };
}

function direction(s: Seg, t: 0 | 1): XY {
  let from = t === 0 ? s.from : (s.c2 ?? s.from);
  let to = t === 0 ? (s.c1 ?? s.to) : s.to;
  if (dist(from, to) < 1e-9) [from, to] = [s.from, s.to];
  const len = dist(from, to) || 1;
  return { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
}

/**
 * The polyline resampled to `n` points spread evenly along its length, keeping the ends.
 * Two outlines resampled to the same count can be mixed point by point: a morph.
 */
export function resample(poly: XY[], n: number): XY[] {
  if (poly.length === 0) return [];
  if (poly.length === 1 || n < 2) return Array.from({ length: Math.max(n, 1) }, () => poly[0]!);
  const cum = [0];
  for (let i = 1; i < poly.length; i++) cum.push(cum[i - 1]! + dist(poly[i - 1]!, poly[i]!));
  const total = cum.at(-1)!;
  if (total < 1e-9) return Array.from({ length: n }, () => poly[0]!);
  const out: XY[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const at = (total * i) / (n - 1);
    while (j < poly.length - 1 && cum[j]! < at) j++;
    const span = cum[j]! - cum[j - 1]! || 1;
    const t = Math.min(1, Math.max(0, (at - cum[j - 1]!) / span));
    const a = poly[j - 1]!;
    const b = poly[j]!;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

export const mix = (a: XY[], b: XY[], t: number): XY[] => a.map((p, i) => ({ x: p.x + (b[i]!.x - p.x) * t, y: p.y + (b[i]!.y - p.y) * t }));

export const polyline = (pts: XY[]) => (pts.length ? `M${pts.map((p) => `${f(p.x)},${f(p.y)}`).join("L")}` : "");
