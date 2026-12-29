import { CLOSEST, imageDistance, type Lens } from "../shared/optics.ts";

/**
 * The ray diagram's scales. Object space (left of the lens) is logarithmic, so
 * 0.5 m and 50 m both fit; image space (lens to sensor) is linear and stretched,
 * the same in x and y, so angles there are true. `focalMax` fixes the image
 * scale, so nothing rescales while values move.
 */
export interface Layout {
  w: number;
  h: number;
  axisY: number;
  /** Px per mm on the image side. */
  q: number;
  sensorX: number;
  /** Where the lens sits for a given lens-to-sensor distance. */
  lensAt(v: number): number;
  /** The lens's half height, px: big enough for its widest aperture. */
  lensHalf: number;
  /** Object distance (m) ↔ x on the axis. */
  xOf(d: number): number;
  dOf(x: number): number;
  /** The ∞ tick, and the near end of the scale. */
  infX: number;
  nearX: number;
  ticks: { d: number; x: number; label: string }[];
  closeUp?: { cx: number; cy: number; r: number };
  showTicks: boolean;
}

const D_MIN = 0.3;
const D_MAX = 100;
const MARKS = [0.5, 1, 2, 5, 10, 50];
/** The close-up's own scale: px per mm on the sensor, so the full-frame sharpness limit spans about 10 px. */
export const CLOSE_K = 340;
/** The scale for a close-up of radius r showing spots up to `widest` mm across: it steps back, by halves, until the biggest fits with room round it. */
export function closeScale(widest: number, r: number): number {
  let k = CLOSE_K;
  while ((widest / 2) * k > r * 0.8 && k > 1) k /= 2;
  return k;
}

export function layout(w: number, h: number, focalMax: number, closeUp: boolean): Layout {
  const m = Math.max(10, Math.min(18, w * 0.035));
  const inner = w - 2 * m;
  // A wide, short box puts the close-up beside the sensor; otherwise it goes below.
  const side = closeUp && h < 300 && w >= 320;
  const sideR = Math.min(54, (h - 56) / 2);
  const right = side && sideR >= 24 ? 2 * sideR + 26 : 0;
  const imageW = (inner - right) * (w < 360 ? 0.44 : 0.4);
  const sensorX = w - m - 8 - right;
  const vMax = (focalMax * CLOSEST) / (CLOSEST - 1);
  const q = imageW / vMax;
  // Room for the lens at its widest (f/1.4 at the longest focal length), within reason.
  const lensHalf = Math.min(h * 0.3, ((focalMax / 1.4) * q) / 2 + 6);
  const nearX = sensorX - imageW - 22;
  const infX = m + 6;
  const span = nearX - infX;
  const infGap = Math.min(28, span * 0.1);
  const logW = span - infGap;
  const lnSpan = Math.log(D_MAX / D_MIN);
  const xOf = (d: number) => {
    if (d <= D_MIN) return nearX + Math.min(14, (1 - d / D_MIN) * 14);
    if (d <= D_MAX) return nearX - (Math.log(d / D_MIN) / lnSpan) * logW;
    return nearX - logW - infGap * (1 - D_MAX / d);
  };
  const dOf = (x: number) => {
    const t = (nearX - x) / logW;
    if (t <= 0) return D_MIN;
    if (t <= 1) return D_MIN * Math.exp(t * lnSpan);
    const u = (nearX - logW - x) / infGap;
    return u >= 0.98 ? 1000 : D_MAX / (1 - u);
  };
  const showTicks = h >= 150;
  // The drawing and the close-up below it, centred as one block.
  const top = Math.max(lensHalf, 44) + 22;
  const below = Math.max(lensHalf, 44) + 18;
  const r = Math.min(56, imageW * 0.42, (h - top - below - 34) / 2);
  const showClose = closeUp && w >= 280 && r >= 30 && !right;
  const block = top + below + (showClose ? 2 * r + 30 : 0);
  const axisY = Math.round(right ? Math.min(h / 2, h - below + 4) : Math.max(top, (h - block) / 2 + top));
  return {
    w,
    h,
    axisY,
    q,
    sensorX,
    lensAt: (v: number) => sensorX - v * q,
    lensHalf,
    xOf,
    dOf,
    infX,
    nearX,
    ticks: [...MARKS.map((d) => ({ d, x: xOf(d), label: String(d) })), { d: Infinity, x: xOf(Infinity), label: "∞" }],
    closeUp: right ? { cx: w - m - sideR - 2, cy: Math.min(axisY, h - sideR - 26), r: sideR } : showClose ? { cx: sensorX - imageW * 0.45, cy: axisY + below + 22 + r, r } : undefined,
    showTicks,
  };
}

export interface Cone {
  /** Where the subject sits on the axis, and the aperture's top and bottom, px. */
  from: { x: number; y: number };
  lensX: number;
  half: number;
  /** The image point (px; Infinity when the rays leave parallel), and whether it's virtual. */
  imageX: number;
  virtual: boolean;
  /** Half the spot where the cone meets the sensor plane, px. */
  spotHalf: number;
  /** The cone as polygons: into the lens, and from the lens to the sensor plane. */
  inbound: string;
  outbound: string;
}

/** A subject's cone of rays through the aperture, converging toward its image and cut by the sensor. */
export function cone(Lay: Layout, L: Lens, d: number, apertureHalf: number): Cone {
  const lensX = Lay.lensAt(L.v);
  const y = Lay.axisY;
  const fromX = Math.min(Lay.xOf(d), lensX - 6);
  const vd = imageDistance(L, d);
  const virtual = vd < 0;
  const a = apertureHalf;
  const sx = Lay.sensorX;
  // Half-width at the sensor plane: the cone narrows to the image point, then widens past it.
  const reach = sx - lensX;
  const spotHalf = !Number.isFinite(vd) ? a : virtual ? a * (1 + reach / (-vd * Lay.q)) : a * Math.abs(vd * Lay.q - reach) / (vd * Lay.q);
  const imageX = Number.isFinite(vd) ? lensX + vd * Lay.q : Infinity;
  const p = (x: number, yy: number) => `${x.toFixed(1)} ${yy.toFixed(1)}`;
  const inbound = `M${p(fromX, y)}L${p(lensX, y - a)}L${p(lensX, y + a)}Z`;
  const crosses = !virtual && Number.isFinite(imageX) && imageX < sx;
  const outbound = crosses
    ? `M${p(lensX, y - a)}L${p(imageX, y)}L${p(lensX, y + a)}ZM${p(imageX, y)}L${p(sx, y - spotHalf)}L${p(sx, y + spotHalf)}Z`
    : `M${p(lensX, y - a)}L${p(sx, y - spotHalf)}L${p(sx, y + spotHalf)}L${p(lensX, y + a)}Z`;
  return { from: { x: fromX, y }, lensX, half: a, imageX, virtual, spotHalf, inbound, outbound };
}

/** One edge ray in the close-up: the line through the aperture's edge and the image point, in sensor mm (x along the axis from the sensor, y up). */
export function edgeRay(L: Lens, d: number, sign: 1 | -1): { x0: number; y0: number; dx: number; dy: number } {
  const A = L.f / L.N;
  const vd = imageDistance(L, d);
  const x0 = -L.v;
  const y0 = (sign * A) / 2;
  if (!Number.isFinite(vd)) return { x0, y0, dx: 1, dy: 0 };
  // Toward the image point (real), or away from the virtual one.
  const tx = vd - L.v;
  return { x0, y0, dx: tx - x0, dy: -y0 };
}
