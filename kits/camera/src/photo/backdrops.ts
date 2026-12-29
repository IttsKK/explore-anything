import { circle, poly, rect } from "./glyphs.ts";
import type { SceneColour } from "./palette.ts";
import { X, Y, pxPerM, type Box, type Projection } from "./project.ts";

/**
 * The scenery behind the subjects, built in the world (metres) and projected,
 * so it zooms, shrinks and blurs honestly with the lens. Each backdrop has a far
 * layer at one depth, a ground, and optionally a string of point lights.
 */
export const BACKDROPS = ["park", "street", "night", "studio", "plain"] as const;
export type BackdropName = (typeof BACKDROPS)[number];

/** A shape in frame px. */
export interface Shape {
  d: string;
  fill?: SceneColour;
  stroke?: SceneColour;
  width?: number;
}

export interface Ground {
  base: SceneColour;
  /** Stripes across the ground (mown grass, paving) every `every` metres, for texture that shows blur. */
  stripe?: SceneColour;
  every?: number;
  /** A road running away from the camera, with a dashed centre line. */
  road?: { surface: SceneColour; line: SceneColour; halfWidth: number };
}

export interface StringLights {
  depth: number;
  /** The wire, px. */
  wire: Shape;
  /** Bulb centres, px. */
  bulbs: { i: number; x: number; y: number }[];
  /** Bulb size, m. */
  size: number;
}

export interface Backdrop {
  /** How far the far layer is, m: sets its blur. */
  depth: number;
  /** Sky (or wall) colours, top and at the horizon. */
  sky: [SceneColour, SceneColour];
  far(P: Projection, span: Box): Shape[];
  ground: Ground;
  lights?(P: Projection, span: Box): StringLights;
  /** Subjects in this light look like this (a night scene dims them): a CSS filter, or none. */
  tint?: string;
  /** Scene brightness as EV at ISO 100, when the lesson doesn't set `light`. */
  light: number;
}

/** A steady pseudo-random number in [0, 1) for an index, so scenery never shuffles. */
export const hash = (i: number, salt = 0): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Indices i whose x = i·step lies within the span at depth d (plus a margin). */
function across(P: Projection, span: Box, d: number, step: number, margin = 0): number[] {
  const s = pxPerM(P, d);
  const lo = Math.floor(((span.l - P.W / 2) / s - margin) / step);
  const hi = Math.ceil(((span.r - P.W / 2) / s + margin) / step);
  const out: number[] = [];
  for (let i = lo; i <= hi && out.length < 400; i++) out.push(i);
  return out;
}

/** A rectangle in world metres (x from its left, h above the ground) at depth d, as px. */
const block = (P: Projection, d: number, x: number, w: number, h0: number, h1: number, r = 0) => rect(X(P, x, d), Y(P, h1, d), w * pxPerM(P, d), (h1 - h0) * pxPerM(P, d), r * pxPerM(P, d));

function park(P: Projection, span: Box): Shape[] {
  const hills = 900;
  const xs = across(P, span, hills, 40, 40);
  const top = xs.map((i): [number, number] => {
    const x = i * 40;
    return [X(P, x, hills), Y(P, 70 + 32 * Math.sin(x / 260) + 14 * Math.sin(x / 83 + 1), hills)];
  });
  const base = Y(P, -3, hills);
  const shapes: Shape[] = [{ d: poly([[top[0]![0], base], ...top, [top.at(-1)![0], base]]), fill: "hills" }];
  const line = 150;
  const s = pxPerM(P, line);
  shapes.push({ d: rect(span.l, Y(P, 4.5, line), span.r - span.l, Y(P, -1, line) - Y(P, 4.5, line)), fill: "treeline-dark" });
  const crowns = across(P, span, line, 7, 8)
    .map((i) => {
      const r = 3 + 2.2 * hash(i, 1);
      return circle(X(P, i * 7 + 3 * hash(i, 2), line), Y(P, 3.5 + r * 0.8 + 2 * hash(i, 3), line), r * s);
    })
    .join("");
  shapes.push({ d: crowns, fill: "treeline" });
  return shapes;
}

function street(P: Projection, span: Box): Shape[] {
  const d = 45;
  const shapes: Shape[] = [];
  const colours: SceneColour[] = ["building-a", "building-b", "building-c"];
  for (const i of across(P, span, d, 12, 12)) {
    const h = 9 + 13 * hash(i, 4);
    shapes.push({ d: block(P, d, i * 12, 12.05, -1, h), fill: colours[Math.abs(i) % 3]! });
    let windows = "";
    for (let col = 0; col < 3; col++) for (let row = 0; 3 + row * 3.4 + 1.8 < h - 0.8; row++) windows += block(P, d, i * 12 + 1.6 + col * 3.6, 1.6, 3 + row * 3.4, 4.8 + row * 3.4, 0.1);
    if (windows) shapes.push({ d: windows, fill: "building-window" });
  }
  return shapes;
}

function night(P: Projection, span: Box): Shape[] {
  const shapes: Shape[] = [];
  for (const [d, step, salt, fill] of [[700, 34, 7, "skyline-far"], [350, 26, 9, "skyline"]] as const) {
    let lit = "";
    for (const i of across(P, span, d, step, step)) {
      const w = step * (0.7 + 0.3 * hash(i, salt));
      const h = 22 + 80 * hash(i, salt + 1) ** 2;
      shapes.push({ d: block(P, d, i * step, w, -2, h), fill });
      if (d > 400) continue;
      for (let c = 0; c * 4 + 3 < w; c++) for (let r = 0; r * 4.5 + 6 < h; r++) if (hash(i * 97 + c * 13 + r, 3) > 0.74) lit += block(P, d, i * step + 1.5 + c * 4, 1.8, 3 + r * 4.5, 5.4 + r * 4.5);
    }
    if (lit) shapes.push({ d: lit, fill: "night-window" });
  }
  return shapes;
}

/** Festoon lights strung between posts, 16 m back: the bulbs that become discs of bokeh. */
function festoon(P: Projection, span: Box): StringLights {
  const depth = 16;
  const height = (x: number) => {
    const u = ((((x - 4.5) / 9) % 1) + 1) % 1;
    return 2.75 + 0.6 * (2 * u - 1) ** 2;
  };
  const xs = across(P, span, depth, 0.3, 1).map((i) => i * 0.3);
  const wire = `M${xs.map((x) => `${X(P, x, depth).toFixed(1)} ${Y(P, height(x), depth).toFixed(1)}`).join("L")}`;
  const bulbs = across(P, span, depth, 0.6, 1).map((i) => {
    const x = i * 0.6 + 0.3;
    return { i, x: X(P, x, depth), y: Y(P, height(x) - 0.09, depth) };
  });
  return { depth, wire: { d: wire, stroke: "wire", width: 0.03 * pxPerM(P, depth) }, bulbs, size: 0.09 };
}

/** A studio sweep or a plain wall: just its gradient, meeting the floor at the horizon. */
const bare = (): Shape[] => [];

export const BACKDROP: Record<BackdropName, Backdrop> = {
  park: { depth: 150, sky: ["sky-top", "sky-low"], far: park, ground: { base: "grass", stripe: "grass-stripe", every: 2.4 }, light: 14 },
  street: {
    depth: 45,
    sky: ["sky-top", "sky-low"],
    far: street,
    ground: { base: "building-b", stripe: "building-a", every: 1.5, road: { surface: "road", line: "road-line", halfWidth: 3.6 } },
    light: 12,
  },
  night: { depth: 350, sky: ["night-top", "night-low"], far: night, ground: { base: "night-ground", stripe: "night-stripe", every: 1.8 }, lights: festoon, tint: "brightness(0.6) saturate(0.75)", light: 3 },
  studio: { depth: 6, sky: ["paper", "paper-low"], far: bare, ground: { base: "paper-low" }, light: 9 },
  plain: { depth: 25, sky: ["wall", "wall-low"], far: bare, ground: { base: "wall-low" }, light: 12 },
};
