import type { Pose } from "./sample.ts";
import { dragAt, weightAt } from "./sample.ts";
import type { BodySetup, Setup } from "./setup.ts";
import type { Mapper } from "./view.ts";

/**
 * Force and velocity arrows on a body. All forces share one newtons-per-px
 * scale and all velocities one m/s-per-px scale, both fixed from the setup
 * (not the moment), so lengths compare honestly and never rescale as things move.
 */

export type ArrowKind = "velocity" | "weight" | "normal" | "friction" | "drag" | "net";

export interface ArrowDraw {
  key: string;
  kind: ArrowKind;
  /** Start and tip, px. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  label: string;
}

const NAMES: Record<ArrowKind, string> = { velocity: "v", weight: "W", normal: "N", friction: "f", drag: "drag", net: "net" };
/** Arrows shorter than this hide, with their label. */
export const MIN_ARROW = 6;

/** The forces on a body at a moment, N. */
export function forcesOn(setup: Setup, b: BodySetup, p: Pose): Record<Exclude<ArrowKind, "velocity">, [number, number]> {
  const weight = weightAt(setup, b, p.x, p.y);
  const drag = dragAt(setup, b, p.vx, p.vy);
  const net: [number, number] = [weight[0] + drag[0] + p.normal[0] + p.friction[0], weight[1] + drag[1] + p.normal[1] + p.friction[1]];
  return { weight, normal: p.normal, friction: p.friction, drag, net };
}

/** Px per newton: the heaviest body with force arrows gets a weight arrow `reach` px long. */
export function forceScale(setup: Setup, arrows: Record<string, string[]>, reach: number): number {
  const g = setup.attractors.length ? Math.max(...setup.attractors.map((a) => a.pull)) : setup.gravity;
  const heaviest = Math.max(0, ...setup.bodies.filter((b) => (arrows[b.id] ?? []).some((a) => a !== "velocity")).map((b) => b.mass * g));
  return heaviest > 0 ? reach / heaviest : 0;
}

/** Px per m/s: a typical speed for this world (what a fall across the view, or an orbit, reaches) gets `reach` px. */
export function velocityScale(setup: Setup, viewHeight: number, reach: number): number {
  const typical = setup.attractors.length
    ? Math.max(...setup.attractors.map((a) => Math.sqrt(a.pull * a.radius)))
    : setup.gravity > 0
      ? Math.sqrt(2 * setup.gravity * Math.max(0.5, viewHeight))
      : 5;
  return reach / typical;
}

/** `drawn` is the body as drawn (grown when small, lifted off what it rests on): arrows start at its outline. */
export function arrowsFor(setup: Setup, b: BodySetup, p: Pose, kinds: readonly string[], m: Mapper, perN: number, perV: number, drawn: { body: BodySetup; x: number; y: number } = { body: b, x: p.x, y: p.y }): ArrowDraw[] {
  const out: ArrowDraw[] = [];
  const cx = m.px(drawn.x);
  const cy = m.py(drawn.y);
  const forces = forcesOn(setup, b, p);
  for (const kind of kinds as ArrowKind[]) {
    const [vx, vy] = kind === "velocity" ? [p.vx * perV, p.vy * perV] : [forces[kind][0] * perN, forces[kind][1] * perN];
    const len = Math.hypot(vx, vy);
    if (len < MIN_ARROW) continue;
    // Arrows start at the body's edge, so a short one is never hidden under the body; the length is still the force.
    const out0 = edge(drawn.body, p.angle, vx / len, vy / len, m.k) + 2;
    const x0 = cx + (vx / len) * out0;
    const y0 = cy - (vy / len) * out0;
    out.push({ key: `${b.id}:${kind}`, kind, x0, y0, x1: x0 + vx, y1: y0 - vy, label: NAMES[kind] });
  }
  return out;
}

/** Px from a body's centre to its outline in direction (ux, uy) (y up). */
function edge(b: BodySetup, angle: number, ux: number, uy: number, k: number): number {
  if (b.shape === "ball") return Math.max(3, (b.w / 2) * k);
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  const lx = Math.abs(ux * c - uy * s);
  const ly = Math.abs(ux * s + uy * c);
  const hw = Math.max(2, (b.w / 2) * k);
  const hh = Math.max(1.5, (b.h / 2) * k);
  return Math.min(lx > 1e-9 ? hw / lx : Infinity, ly > 1e-9 ? hh / ly : Infinity);
}

/** An arrowhead as a closed path at the tip of (x0, y0) → (x1, y1). */
export function headPath(a: { x0: number; y0: number; x1: number; y1: number }, size = 7): string {
  const len = Math.hypot(a.x1 - a.x0, a.y1 - a.y0) || 1;
  const ux = (a.x1 - a.x0) / len;
  const uy = (a.y1 - a.y0) / len;
  const s = Math.min(size, len * 0.45);
  const bx = a.x1 - ux * s;
  const by = a.y1 - uy * s;
  const w = s * 0.55;
  return `M${a.x1.toFixed(1)},${a.y1.toFixed(1)}L${(bx - uy * w).toFixed(1)},${(by + ux * w).toFixed(1)}L${(bx + uy * w).toFixed(1)},${(by - ux * w).toFixed(1)}Z`;
}

/** The shaft, stopping short of the tip so the line end doesn't poke past the head. */
export function shaftPath(a: { x0: number; y0: number; x1: number; y1: number }, size = 7): string {
  const len = Math.hypot(a.x1 - a.x0, a.y1 - a.y0) || 1;
  const k = Math.max(0, len - Math.min(size, len * 0.45) * 0.7) / len;
  return `M${a.x0.toFixed(1)},${a.y0.toFixed(1)}L${(a.x0 + (a.x1 - a.x0) * k).toFixed(1)},${(a.y0 + (a.y1 - a.y0) * k).toFixed(1)}`;
}
