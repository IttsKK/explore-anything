import type { Kind } from "../shared/kinds.ts";
import type { SceneColour } from "./palette.ts";

/**
 * Each subject as a flat, geometric cut-out, drawn in metres at its real size:
 * x to the right of its centre, y up from its base as negative numbers (SVG's y
 * points down). `main` is the part a `tone` tints (a jacket, a car's body).
 */
export interface Part {
  d: string;
  fill?: SceneColour | "main";
  /** A line instead of a fill, its width in metres. */
  stroke?: SceneColour | "main";
  width?: number;
}

const n = (v: number) => Number(v.toFixed(3));

export function rect(x: number, y: number, w: number, h: number, r = 0): string {
  const rr = Math.min(r, w / 2, h / 2);
  if (rr <= 0) return `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
  return `M${n(x + rr)} ${n(y)}h${n(w - 2 * rr)}a${n(rr)} ${n(rr)} 0 0 1 ${n(rr)} ${n(rr)}v${n(h - 2 * rr)}a${n(rr)} ${n(rr)} 0 0 1 ${n(-rr)} ${n(rr)}h${n(-(w - 2 * rr))}a${n(rr)} ${n(rr)} 0 0 1 ${n(-rr)} ${n(-rr)}v${n(-(h - 2 * rr))}a${n(rr)} ${n(rr)} 0 0 1 ${n(rr)} ${n(-rr)}Z`;
}

export const circle = (cx: number, cy: number, r: number): string => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;

export const poly = (pts: [number, number][]): string => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;

const line = (pts: [number, number][]): string => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`;

const ellipse = (cx: number, cy: number, rx: number, ry: number): string => `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`;

const person: Part[] = [
  { d: rect(-0.16, -0.86, 0.145, 0.86, 0.05), fill: "trousers" },
  { d: rect(0.015, -0.86, 0.145, 0.86, 0.05), fill: "trousers" },
  { d: rect(-0.19, -0.06, 0.18, 0.06, 0.03), fill: "shoe" },
  { d: rect(0.01, -0.06, 0.18, 0.06, 0.03), fill: "shoe" },
  { d: rect(-0.045, -1.5, 0.09, 0.14), fill: "skin" },
  // Shoulders, arms and body as one silhouette, with a slit under each arm.
  {
    d: "M-0.1 -1.43L0.1 -1.43Q0.275 -1.43 0.275 -1.27L0.275 -0.79Q0.275 -0.745 0.231 -0.745Q0.188 -0.745 0.188 -0.79L0.188 -1.17L0.165 -0.8L-0.165 -0.8L-0.188 -1.17L-0.188 -0.79Q-0.188 -0.745 -0.231 -0.745Q-0.275 -0.745 -0.275 -0.79L-0.275 -1.27Q-0.275 -1.43 -0.1 -1.43Z",
    fill: "main",
  },
  { d: circle(-0.231, -0.75, 0.042), fill: "skin" },
  { d: circle(0.231, -0.75, 0.042), fill: "skin" },
  { d: ellipse(0, -1.585, 0.098, 0.116), fill: "skin" },
  { d: "M-0.102 -1.575Q-0.11 -1.71 0 -1.71Q0.11 -1.71 0.102 -1.575Q0.07 -1.64 -0.02 -1.635Q-0.08 -1.625 -0.102 -1.575Z", fill: "hair" },
];

const cyclist: Part[] = [
  { d: circle(-0.55, -0.34, 0.31), stroke: "tyre", width: 0.06 },
  { d: circle(0.6, -0.34, 0.31), stroke: "tyre", width: 0.06 },
  { d: line([[-0.55, -0.34], [-0.12, -0.36], [0.38, -0.78], [-0.2, -0.82], [-0.12, -0.36]]), stroke: "bike", width: 0.045 },
  { d: line([[0.6, -0.34], [0.38, -0.78], [0.33, -0.98], [0.2, -1.0]]), stroke: "bike", width: 0.045 },
  { d: line([[-0.27, -0.88], [-0.12, -0.88]]), stroke: "bike", width: 0.05 },
  // Leg, torso leaning to the bars, arm.
  { d: line([[-0.2, -0.9], [0.1, -0.6], [-0.1, -0.36]]), stroke: "trousers", width: 0.12 },
  { d: line([[-0.18, -0.95], [0.12, -1.42]]), stroke: "main", width: 0.24 },
  { d: line([[0.1, -1.36], [0.3, -1.04]]), stroke: "main", width: 0.08 },
  { d: circle(0.24, -1.6, 0.105), fill: "skin" },
  { d: "M0.13 -1.62Q0.14 -1.75 0.25 -1.74Q0.36 -1.73 0.35 -1.63Q0.3 -1.68 0.13 -1.62Z", fill: "hair" },
];

const tree: Part[] = [
  { d: poly([[-0.2, 0], [0.2, 0], [0.13, -2.6], [-0.13, -2.6]]), fill: "bark" },
  { d: circle(-1.15, -3.25, 1.05), fill: "foliage" },
  { d: circle(1.2, -3.35, 1.1), fill: "foliage" },
  { d: circle(0, -4.05, 1.55), fill: "foliage" },
  { d: circle(0.15, -5.05, 0.95), fill: "foliage" },
  { d: circle(-0.55, -4.55, 0.55), fill: "foliage-light" },
  { d: circle(0.75, -3.55, 0.45), fill: "foliage-light" },
];

const lamp: Part[] = [
  { d: poly([[-0.17, 0], [0.17, 0], [0.09, -0.3], [-0.09, -0.3]]), fill: "metal" },
  { d: rect(-0.045, -3.25, 0.09, 3.0), fill: "metal" },
  { d: poly([[-0.25, -3.25], [0.25, -3.25], [0.13, -3.52], [-0.13, -3.52]]), fill: "metal-light" },
  { d: rect(-0.05, -3.6, 0.1, 0.1, 0.03), fill: "metal" },
  { d: ellipse(0, -3.29, 0.12, 0.05), fill: "bulb" },
];

const flower: Part[] = [
  { d: line([[0, 0], [0, -0.33]]), stroke: "stem", width: 0.016 },
  { d: "M0 -0.12Q0.08 -0.2 0.12 -0.16Q0.07 -0.1 0 -0.12Z", fill: "stem" },
  ...[0, 1, 2, 3, 4].map((i): Part => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return { d: circle(Math.cos(a) * 0.055, -0.35 + Math.sin(a) * 0.055, 0.05), fill: "main" };
  }),
  { d: circle(0, -0.35, 0.032), fill: "petal-centre" },
];

const bird: Part[] = [
  { d: ellipse(0, -0.09, 0.13, 0.06), fill: "main" },
  { d: circle(0.12, -0.13, 0.045), fill: "main" },
  { d: poly([[0.16, -0.14], [0.22, -0.125], [0.16, -0.11]]), fill: "beak" },
  { d: poly([[-0.06, -0.11], [0.06, -0.1], [-0.1, -0.2]]), fill: "bird" },
  { d: poly([[-0.12, -0.1], [-0.18, -0.13], [-0.17, -0.06]]), fill: "bird" },
];

const car: Part[] = [
  { d: "M-2.0 -0.32L-2.15 -0.5Q-2.15 -0.88 -1.8 -0.92L-1.15 -0.98L-0.6 -1.42Q-0.5 -1.5 -0.3 -1.5L0.75 -1.5Q0.95 -1.5 1.08 -1.38L1.45 -0.98L1.95 -0.9Q2.15 -0.86 2.15 -0.6L2.15 -0.32Z", fill: "main" },
  { d: poly([[-0.95, -1.0], [-0.52, -1.36], [0.12, -1.36], [0.12, -1.0]]), fill: "car-window" },
  { d: poly([[0.24, -1.0], [0.24, -1.36], [0.74, -1.36], [1.12, -1.0]]), fill: "car-window" },
  { d: circle(-1.35, -0.33, 0.33), fill: "tyre" },
  { d: circle(1.35, -0.33, 0.33), fill: "tyre" },
  { d: circle(-1.35, -0.33, 0.14), fill: "metal-light" },
  { d: circle(1.35, -0.33, 0.14), fill: "metal-light" },
];

const house: Part[] = [
  { d: rect(-3.9, -4.6, 7.8, 4.6), fill: "house-wall" },
  { d: poly([[-4.5, -4.5], [4.5, -4.5], [0, -7.5]]), fill: "roof" },
  { d: rect(-0.55, -2.3, 1.1, 2.3, 0.1), fill: "door" },
  ...[-2.6, 1.5].flatMap((x) => [{ d: rect(x, -3.7, 1.1, 1.1, 0.08), fill: "house-window" as const }, { d: rect(x, -1.9, 1.1, 1.1, 0.08), fill: "house-window" as const }]),
];

export const GLYPHS: Record<Kind, Part[]> = { person, cyclist, tree, lamp, flower, bird, car, house };

/** A kind's own colour for its `main` parts, when the subject has no tone. */
export const NATURAL: Record<Kind, SceneColour> = {
  person: "jacket",
  cyclist: "rider-top",
  tree: "foliage",
  lamp: "metal",
  flower: "petal",
  bird: "bird",
  car: "car",
  house: "house-wall",
};

/** Where on a subject the camera's AF bracket sits, as a fraction of its height from the base. */
export const FOCUS_POINT: Record<Kind, number> = { person: 0.9, cyclist: 0.8, tree: 0.7, lamp: 0.9, flower: 0.82, bird: 0.5, car: 0.55, house: 0.45 };
