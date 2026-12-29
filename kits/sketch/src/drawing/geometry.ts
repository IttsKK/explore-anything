import type { Rect } from "@explore/kit-core";
import { outline, polyline } from "./curve.ts";
import type { CircleShape, LineShape, PathShape, RectShape } from "./kinds.ts";
import { angleOf, apply, flipped, mul, rotateAbout, scaleOf, type Mat, type XY } from "./matrix.ts";

/**
 * Leaf shapes worked out in px: an outline to stroke, a region to fill, arrowheads,
 * and the box and line pieces that labels keep clear of. Everything is computed on
 * screen, so strokes, corners and heads keep their px size at any scale.
 */

export interface Outlined {
  /** The stroke. Empty when there's nothing to draw (a zero size, a zero sweep). */
  d: string;
  /** The region to fill, when the shape is closed. */
  area?: string;
  heads: string[];
  box: Rect;
  /** Dense points along the outline, for label placement. */
  trace: XY[][];
  closed: boolean;
  /** Small enough to land like a point rather than draw in. */
  small: boolean;
  /** For a line: its two ends, for labels beside it. */
  ends?: [XY, XY];
}

export const NONE: Outlined = { d: "", heads: [], box: { l: 0, t: 0, r: 0, b: 0 }, trace: [], closed: false, small: false };

const HEAD = { fine: 7, normal: 9, bold: 11 } as const;
/** Rounded corners: a small screen-sized radius, never more than a quarter of the short side. */
const CORNER = 6;
const f = (n: number) => (Math.round(n * 100) / 100).toString();
const pt = (p: XY) => `${f(p.x)},${f(p.y)}`;
const ok = (...ns: number[]) => ns.every(Number.isFinite);

export function boxOf(points: XY[]): Rect {
  if (!points.length) return { l: 0, t: 0, r: 0, b: 0 };
  let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) [l, t, r, b] = [Math.min(l, p.x), Math.min(t, p.y), Math.max(r, p.x), Math.max(b, p.y)];
  return { l, t, r, b };
}

export function rectOutline(s: RectShape, m: Mat): Outlined {
  if (!ok(s.x, s.y, s.w, s.h)) return NONE;
  const [x0, x1] = [Math.min(s.x, s.x + s.w), Math.max(s.x, s.x + s.w)];
  const [y0, y1] = [Math.min(s.y, s.y + s.h), Math.max(s.y, s.y + s.h)];
  const k = mul(m, rotateAbout(s.rotate ?? 0, (x0 + x1) / 2, (y0 + y1) / 2));
  const corners = [apply(k, x0, y0), apply(k, x1, y0), apply(k, x1, y1), apply(k, x0, y1)];
  const wPx = Math.abs(x1 - x0) * scaleOf(k);
  const hPx = Math.abs(y1 - y0) * scaleOf(k);
  if (wPx < 0.5 && hPx < 0.5) return NONE;
  const r = s.corners === "square" ? 0 : Math.min(CORNER, Math.min(wPx, hPx) / 4);
  const d = roundedPolygon(corners, r);
  return { d, area: d, heads: [], box: boxOf(corners), trace: [[...corners, corners[0]!]], closed: true, small: false };
}

/** A closed polygon with each corner rounded by a quadratic curve of radius about `r` px. */
export function roundedPolygon(p: XY[], r: number): string {
  const n = p.length;
  if (r <= 0.01) return `M${p.map(pt).join("L")}Z`;
  const toward = (a: XY, b: XY, d: number): XY => {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const k = Math.min(d, len / 2) / len;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };
  const mid = { x: (p[0]!.x + p[1]!.x) / 2, y: (p[0]!.y + p[1]!.y) / 2 };
  let d = `M${pt(mid)}`;
  for (let i = 1; i <= n; i++) {
    const c = p[i % n]!;
    d += `L${pt(toward(c, p[(i - 1 + n) % n]!, r))}Q${pt(c)},${pt(toward(c, p[(i + 1) % n]!, r))}`;
  }
  return `${d}Z`;
}

export function circleOutline(s: CircleShape, m: Mat, fill: "none" | "soft" | "solid"): Outlined {
  const [rx, ry] = typeof s.r === "number" ? [s.r, s.r] : s.r;
  if (!ok(s.x, s.y, rx, ry) || Math.abs(rx) < 1e-9 || Math.abs(ry) < 1e-9) return NONE;
  const k = mul(m, rotateAbout(s.rotate ?? 0, s.x, s.y));
  const sc = scaleOf(k);
  const [Rx, Ry] = [Math.abs(rx), Math.abs(ry)];
  const inner = s.inner !== undefined && s.inner > 0 && s.inner < Math.min(Rx, Ry) ? s.inner : 0;
  const at = (deg: number, kx = Rx, ky = Ry) => apply(k, s.x + kx * Math.cos((deg * Math.PI) / 180), s.y + ky * Math.sin((deg * Math.PI) / 180));
  const axis = angleOf(k);
  const flip = flipped(k);
  const arc = (from: number, to: number, kx: number, ky: number) => {
    // In pieces under 180°, so a large sweep is never ambiguous.
    const n = Math.max(1, Math.ceil(Math.abs(to - from) / 170));
    let d = "";
    for (let i = 1; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      d += `A${f(kx * sc)},${f(ky * sc)},${f(axis)},0,${(to > from) !== flip ? 1 : 0},${pt(at(a, kx, ky))}`;
    }
    return d;
  };
  const sample = (from: number, to: number, kx: number, ky: number) => {
    const n = Math.max(4, Math.ceil(Math.abs(to - from) / 10));
    return Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n, kx, ky));
  };
  const small = Math.max(Rx, Ry) * sc < 9;
  const sweep = s.sweep;
  const full = !sweep || Math.abs(sweep[1] - sweep[0]) >= 360;
  if (full) {
    const ring = (kx: number, ky: number) => `M${pt(at(0, kx, ky))}${arc(0, 360, kx, ky)}Z`;
    const d = ring(Rx, Ry) + (inner ? ring(inner * (Rx / Math.max(Rx, Ry)), inner * (Ry / Math.max(Rx, Ry))) : "");
    const trace = [sample(0, 360, Rx, Ry), ...(inner ? [sample(0, 360, inner, inner)] : [])];
    return { d, area: d, heads: [], box: boxOf(trace[0]!), trace, closed: true, small };
  }
  const [a0, a1] = sweep;
  if (Math.abs(a1 - a0) < 1e-6) return NONE;
  const outer = sample(a0, a1, Rx, Ry);
  if (fill === "none" && !inner) {
    const d = `M${pt(at(a0))}${arc(a0, a1, Rx, Ry)}`;
    return { d, heads: [], box: boxOf(outer), trace: [outer], closed: false, small };
  }
  const centre = apply(k, s.x, s.y);
  const d = inner
    ? `M${pt(at(a0))}${arc(a0, a1, Rx, Ry)}L${pt(at(a1, inner, inner))}${arc(a1, a0, inner, inner)}Z`
    : `M${pt(centre)}L${pt(at(a0))}${arc(a0, a1, Rx, Ry)}Z`;
  const trace = inner ? [[...outer, ...sample(a1, a0, inner, inner), outer[0]!]] : [[centre, ...outer, centre]];
  return { d, area: d, heads: [], box: boxOf(trace[0]!), trace, closed: true, small };
}

/** A filled dart at `tip`, pointing along `dir` (a unit vector). */
function head(tip: XY, dir: XY, len: number): string {
  const w = len * 0.42;
  const n = { x: -dir.y, y: dir.x };
  const base = { x: tip.x - dir.x * len, y: tip.y - dir.y * len };
  const back = { x: tip.x - dir.x * len * 0.78, y: tip.y - dir.y * len * 0.78 };
  return `M${pt(tip)}L${pt({ x: base.x + n.x * w, y: base.y + n.y * w })}L${pt(back)}L${pt({ x: base.x - n.x * w, y: base.y - n.y * w })}Z`;
}

const back = (p: XY, dir: XY, d: number): XY => ({ x: p.x - dir.x * d, y: p.y - dir.y * d });

export function lineOutline(s: LineShape, m: Mat, defaultArrow: "none" | "end"): Outlined {
  if (!ok(...s.from, ...s.to)) return NONE;
  const k = mul(m, rotateAbout(s.rotate ?? 0, (s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2));
  const a = apply(k, ...s.from);
  const b = apply(k, ...s.to);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 0.5) return NONE;
  const bend = Number.isFinite(s.bend) ? (s.bend ?? 0) : 0;
  // Left of a→b on screen, so +bend bows the same way whichever way y runs.
  const c = { x: (a.x + b.x) / 2 + ((b.y - a.y) / len) * bend * len * 0.6, y: (a.y + b.y) / 2 - ((b.x - a.x) / len) * bend * len * 0.6 };
  const arrows = s.arrow ?? defaultArrow;
  const L = Math.min(HEAD[s.weight ?? "normal"], len * 0.4);
  const unit = (p: XY, q: XY) => {
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: (q.x - p.x) / d, y: (q.y - p.y) / d };
  };
  const endDir = unit(bend ? c : a, b);
  const startDir = unit(bend ? c : b, a);
  const heads: string[] = [];
  let [p, q] = [a, b];
  if (arrows === "end" || arrows === "both") {
    heads.push(head(b, endDir, L));
    q = back(b, endDir, L * 0.7);
  }
  if (arrows === "start" || arrows === "both") {
    heads.push(head(a, startDir, L));
    p = back(a, startDir, L * 0.7);
  }
  const d = bend ? `M${pt(p)}Q${pt(c)},${pt(q)}` : `M${pt(p)}L${pt(q)}`;
  const trace = bend ? Array.from({ length: 17 }, (_, i) => quad(a, c, b, i / 16)) : [a, b];
  return { d, heads, box: boxOf(trace), trace: [trace], closed: false, small: false, ends: [a, b] };
}

const quad = (a: XY, c: XY, b: XY, t: number): XY => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

/** A path through points already on screen (the view morphs them first). */
export function pathOutline(s: PathShape, px: XY[], weight: "fine" | "normal" | "bold"): Outlined {
  const closed = Boolean(s.closed);
  const o = outline(px, Boolean(s.smooth), closed);
  if (!o.d) return NONE;
  const heads: string[] = [];
  let d = o.d;
  const arrows = closed ? "none" : (s.arrow ?? "none");
  if (arrows !== "none") {
    const L = HEAD[weight];
    const pts = [...px];
    if (arrows === "end" || arrows === "both") {
      heads.push(head(pts.at(-1)!, o.endDir, L));
      pts[pts.length - 1] = back(pts.at(-1)!, o.endDir, L * 0.7);
    }
    if (arrows === "start" || arrows === "both") {
      const dir = { x: -o.startDir.x, y: -o.startDir.y };
      heads.push(head(pts[0]!, dir, L));
      pts[0] = back(pts[0]!, dir, L * 0.7);
    }
    d = outline(pts, Boolean(s.smooth), false).d;
  }
  return { d, ...(closed ? { area: d } : {}), heads, box: boxOf(o.dense), trace: [o.dense], closed, small: false };
}

/** A morph frame: a straight polyline through many points, which looks like the curve it samples. */
export function morphOutline(px: XY[], closed: boolean): Outlined {
  const d = polyline(px) + (closed ? "Z" : "");
  return { d, ...(closed ? { area: d } : {}), heads: [], box: boxOf(px), trace: [px], closed, small: false };
}
