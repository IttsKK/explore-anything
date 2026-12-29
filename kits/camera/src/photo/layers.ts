import { SIZES } from "../shared/kinds.ts";
import { spot, type CameraSettings, type Lens } from "../shared/optics.ts";
import type { ToneName } from "../shared/schema.ts";
import { BACKDROP, type BackdropName, type Shape } from "./backdrops.ts";
import { FOCUS_POINT, rect } from "./glyphs.ts";
import { Y, grow, groundAt, meet, place, projection, pxPerM, type Box, type Placed, type Projection, type SubjectInput } from "./project.ts";

/**
 * The photo as a stack of flat layers, far to near: the backdrop, bands of
 * ground, then subjects and lights by depth. Each layer carries its own blur
 * (a CSS filter the GPU applies), so a gliding aperture only changes numbers.
 */
export interface ShapeLayer {
  type: "shapes";
  key: string;
  box: Box;
  sigma: number;
  shapes: Shape[];
  /** The backdrop also paints the sky, as a gradient down to the horizon. */
  sky?: boolean;
}

export interface SubjectLayer {
  type: "subject";
  key: string;
  box: Box;
  sigma: number;
  at: Placed;
  tone?: ToneName;
  /** Horizontal offsets of the copies that make up the motion smear, px (one copy when still). */
  copies: number[];
}

export interface Disc {
  key: string;
  x: number;
  y: number;
  r: number;
  o: number;
}

export interface LightLayer {
  type: "lights";
  key: string;
  box: Box;
  discs: Disc[];
}

export type Layer = ShapeLayer | SubjectLayer | LightLayer;

export interface PhotoInput {
  camera: CameraSettings;
  subjects: (SubjectInput & { tone?: ToneName })[];
  backdrop: BackdropName;
  light: number;
}

export interface Composition {
  P: Projection;
  frame: Box;
  layers: Layer[];
  placed: Placed[];
}

/** Gaussian σ for a blur disc of diameter D px: a disc's spread is half its radius. Capped for cost; tiny blur is none. */
export function sigmaFor(D: number, W: number): number {
  const s = D / 4;
  return s < 0.3 ? 0 : Math.min(s, 0.12 * W);
}

const BANDS = 5;
/** Ground stripes stop here: further away they're finer than a pixel. */
const STRIPES_TO = 70;

export function compose(input: PhotoInput, L: Lens, W: number, H: number): Composition {
  const P = projection(L, W, H);
  const frame: Box = { l: 0, t: 0, r: W, b: H };
  const back = BACKDROP[input.backdrop];
  const sigmaAt = (d: number) => sigmaFor(spot(L, d) * P.k, W);
  const span = (sigma: number) => grow(frame, 3 * sigma + 4);
  const layers: Layer[] = [];

  // The backdrop: sky, the ground out to the horizon, and the far scenery.
  const bs = sigmaAt(back.depth);
  const bspan = span(bs);
  const horizonGround: Shape = { d: rect(bspan.l, H / 2, bspan.r - bspan.l, bspan.b - H / 2), fill: back.ground.base };
  layers.push({ type: "shapes", key: "backdrop", box: bspan, sigma: bs, sky: true, shapes: [horizonGround, ...back.far(P, bspan)] });

  // The ground, in bands of depth from the bottom of the frame out to the backdrop.
  const near = groundAt(P, H + 8);
  const far = back.depth;
  if (near < far) {
    const edges = [...Array(BANDS + 1)].map((_, i) => near * (far / near) ** (i / BANDS));
    for (let i = BANDS - 1; i >= 0; i--) {
      const a = edges[i]!;
      const b = edges[i + 1]!;
      const sigma = sigmaAt(Math.sqrt(a * b));
      const sp = span(sigma);
      const box: Box = { l: sp.l, t: Math.max(sp.t, Y(P, 0, b) - 1 - 3 * sigma), r: sp.r, b: i === 0 ? sp.b : Math.min(sp.b, Y(P, 0, a) + 1 + 3 * sigma) };
      if (box.b - box.t < 0.5) continue;
      layers.push({ type: "shapes", key: `ground${i}`, box, sigma, shapes: groundShapes(P, back.ground, a, b, i === 0 ? box.b : Y(P, 0, a) + 1, box) });
    }
  }

  // Subjects and lights, far to near.
  const deep: { depth: number; layer: Layer }[] = [];
  const placed = input.subjects.map((s) => place(P, L, input.camera.shutter, s));
  const intensity = 2 ** (11 - input.light);
  const disc = (key: string, x: number, y: number, size: number, d: number): Disc => {
    const core = Math.max(size * pxPerM(P, d), 2.2);
    const D = Math.min(Math.max(spot(L, d) * P.k, core), 0.2 * W);
    return { key, x, y, r: D / 2, o: Math.max(0.05, Math.min(1, intensity * (core / D) ** 2)) };
  };
  input.subjects.forEach((s, i) => {
    const at = placed[i]!;
    const sigma = sigmaFor(at.blur, W);
    const pad = 3 * sigma + 2;
    const box = meet({ l: at.box.l - at.smear / 2 - pad, t: at.box.t - pad, r: at.box.r + at.smear / 2 + pad, b: at.box.b + pad }, span(sigma));
    if (box) deep.push({ depth: s.distance, layer: { type: "subject", key: `s:${s.id}`, box, sigma, at, tone: s.tone, copies: copies(at.smear) } });
    const light = SIZES[s.kind].light;
    if (light !== undefined) {
      const d = disc(`lamp:${s.id}`, at.x, Y(P, SIZES[s.kind].lift + light, s.distance), 0.2, s.distance);
      if (d.x + d.r > 0 && d.x - d.r < W && d.y + d.r > 0 && d.y - d.r < H) deep.push({ depth: s.distance - 1e-6, layer: { type: "lights", key: `l:${s.id}`, box: frame, discs: [d] } });
    }
  });
  if (back.lights) {
    const string = back.lights(P, span(sigmaAt(16)));
    const sigma = sigmaAt(string.depth);
    deep.push({ depth: string.depth, layer: { type: "shapes", key: "wire", box: span(sigma), sigma, shapes: [string.wire] } });
    const discs = string.bulbs.map((b) => disc(`bulb${b.i}`, b.x, b.y, string.size, string.depth));
    deep.push({ depth: string.depth - 1e-6, layer: { type: "lights", key: "bulbs", box: frame, discs: discs.filter((d) => d.x + d.r > 0 && d.x - d.r < W && d.y + d.r > 0) } });
  }
  deep.sort((a, b) => b.depth - a.depth);
  layers.push(...deep.map((d) => d.layer));
  return { P, frame, layers, placed };
}

/** Copies of a moving subject spread over its smear, so together they average what the shutter saw. */
export function copies(smear: number): number[] {
  if (smear < 1) return [0];
  const n = Math.min(32, Math.max(2, Math.ceil(smear / 2.5)));
  return [...Array(n)].map((_, i) => -smear / 2 + (smear * i) / (n - 1));
}

function groundShapes(P: Projection, g: (typeof BACKDROP)[BackdropName]["ground"], a: number, b: number, bottom: number, box: Box): Shape[] {
  const top = Y(P, 0, b) - 1;
  const shapes: Shape[] = [{ d: rect(box.l, top, box.r - box.l, bottom - top), fill: g.base }];
  if (g.stripe && g.every) {
    let d = "";
    for (let z = Math.ceil(a / g.every) * g.every - g.every; z < Math.min(b, STRIPES_TO); z += g.every) {
      const y0 = Y(P, 0, Math.max(z + g.every / 2, a));
      const y1 = Math.min(Y(P, 0, Math.max(z, a * 0.5)), bottom);
      if (y1 - y0 > 0.3) d += rect(box.l, y0, box.r - box.l, y1 - y0);
    }
    if (d) shapes.push({ d, fill: g.stripe });
  }
  if (g.road) {
    const { surface, line, halfWidth } = g.road;
    const trap = (x0: number, x1: number, z0: number, z1: number) => {
      const s0 = pxPerM(P, z0);
      const s1 = pxPerM(P, z1);
      const c = P.W / 2;
      return `M${(c + x0 * s0).toFixed(1)} ${Y(P, 0, z0).toFixed(1)}L${(c + x1 * s0).toFixed(1)} ${Y(P, 0, z0).toFixed(1)}L${(c + x1 * s1).toFixed(1)} ${Y(P, 0, z1).toFixed(1)}L${(c + x0 * s1).toFixed(1)} ${Y(P, 0, z1).toFixed(1)}Z`;
    };
    const z0 = Math.max(a * 0.6, 0.05);
    shapes.push({ d: trap(-halfWidth, halfWidth, z0, b * 1.01), fill: surface });
    let dashes = "";
    for (let z = Math.floor(a / 6) * 6; z < b; z += 6) {
      const from = Math.max(z, z0);
      const to = Math.min(z + 3, b * 1.01);
      if (to > from) dashes += trap(-0.08, 0.08, from, to);
    }
    if (dashes) shapes.push({ d: dashes, fill: line });
  }
  return shapes;
}

/** The AF bracket: on the subject nearest the focus distance, when it's sharp and in view. A square, px. */
export function afBracket(c: Composition, L: Lens, sharp: (id: string) => boolean): (Box & { id: string }) | undefined {
  const s = L.s === Infinity ? Infinity : L.s / 1000;
  const score = (p: Placed) => (s === Infinity ? -p.distance : Math.abs(Math.log(p.distance / s)));
  const candidates = c.placed.filter((p) => sharp(p.id) && meet(p.box, c.frame));
  const best = candidates.sort((a, b) => score(a) - score(b))[0];
  if (!best) return undefined;
  const size = SIZES[best.kind];
  const side = Math.max(22, Math.min(0.12 * c.P.W, 0.7 * size.w * best.scale, 0.5 * size.h * best.scale));
  const cy = best.y - FOCUS_POINT[best.kind] * size.h * best.scale;
  const fit = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
  const x = fit(best.x, side / 2 + 6, c.P.W - side / 2 - 6);
  const y = fit(cy, side / 2 + 6, c.P.H - side / 2 - 6);
  return { id: best.id, l: x - side / 2, t: y - side / 2, r: x + side / 2, b: y + side / 2 };
}
