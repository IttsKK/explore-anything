import { SIZES, type Kind } from "../shared/kinds.ts";
import { isSharp, lens, magnification, smear, spot, type CameraSettings, type Lens } from "../shared/optics.ts";

/**
 * Where the world lands in the photo: a pinhole through the lens centre onto a
 * sensor `v` mm behind it, scaled so the sensor's width fills the frame. The
 * camera is level at eye height, so the horizon runs through the middle.
 */
export const CAMERA_HEIGHT = 1.5;

export interface Projection {
  /** Frame size, px. */
  W: number;
  H: number;
  /** Px per mm on the sensor. */
  k: number;
  /** Lens-to-sensor distance, mm. */
  v: number;
}

export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

export const projection = (L: Lens, W: number, H: number): Projection => ({ W, H, k: W / L.w, v: L.v });

/** Px per metre of subject at d metres. */
export const pxPerM = (P: Projection, d: number): number => (P.v * P.k) / Math.max(d, 0.001);
export const X = (P: Projection, x: number, d: number): number => P.W / 2 + x * pxPerM(P, d);
/** Screen y of a point `h` metres above the ground at d metres. */
export const Y = (P: Projection, h: number, d: number): number => P.H / 2 - (h - CAMERA_HEIGHT) * pxPerM(P, d);
/** How far away the ground is at screen height y (below the horizon). */
export const groundAt = (P: Projection, y: number): number => (CAMERA_HEIGHT * P.v * P.k) / Math.max(y - P.H / 2, 0.001);

export const grow = (b: Box, by: number): Box => ({ l: b.l - by, t: b.t - by, r: b.r + by, b: b.b + by });
export const meet = (a: Box, b: Box): Box | undefined => {
  const out = { l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) };
  return out.r - out.l > 0.5 && out.b - out.t > 0.5 ? out : undefined;
};

export interface Placed {
  id: string;
  kind: Kind;
  distance: number;
  /** Where its base centre lands, and px per metre there. */
  x: number;
  y: number;
  scale: number;
  /** Its whole outline, px (may run far outside the frame). */
  box: Box;
  /** Blur-spot and smear diameters, px. */
  blur: number;
  smear: number;
}

export interface SubjectInput {
  id: string;
  kind: Kind;
  distance: number;
  x: number;
  speed: number;
}

export function place(P: Projection, L: Lens, shutter: number, s: SubjectInput): Placed {
  const size = SIZES[s.kind];
  const scale = pxPerM(P, s.distance);
  const x = X(P, s.x, s.distance);
  const y = Y(P, size.lift, s.distance);
  const half = (size.w / 2) * scale;
  return {
    id: s.id,
    kind: s.kind,
    distance: s.distance,
    x,
    y,
    scale,
    box: { l: x - half, t: y - size.h * scale, r: x + half, b: y },
    blur: spot(L, s.distance) * P.k,
    smear: smear(L, shutter, s.speed, s.distance) * P.k,
  };
}

/** What the photo publishes about one subject. */
export function subjectFacts(L: Lens, c: CameraSettings, s: SubjectInput, inFrame: boolean) {
  const size = SIZES[s.kind];
  const smearMm = smear(L, c.shutter, s.speed, s.distance);
  return {
    blur: (spot(L, s.distance) / L.w) * 100,
    sharp: isSharp(L, s.distance),
    smear: (smearMm / L.w) * 100,
    frozen: smearMm <= L.coc,
    fills: ((size.h * 1000 * magnification(L, s.distance)) / L.h) * 100,
    inFrame,
  };
}

export { lens };
