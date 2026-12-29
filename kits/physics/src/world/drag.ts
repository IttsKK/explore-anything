import { short } from "@explore/kit-core";
import { upOf, type SurfaceSetup } from "./setup.ts";

/**
 * What a learner's drag sets, snapped where snapping teaches: launch speeds
 * to 0.1 m/s and angles to whole degrees.
 */

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

/** A launch from a drag of the velocity arrow's tip, given its offset in metres-per-second units (up is +y). */
export function launchFrom(dx: number, dy: number): { vx: number; vy: number } {
  const speed = Math.round(Math.hypot(dx, dy) * 10) / 10;
  if (speed === 0) return { vx: 0, vy: 0 };
  const a = rad(Math.round(deg(Math.atan2(dy, dx))));
  return { vx: round3(speed * Math.cos(a)), vy: round3(speed * Math.sin(a)) };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** How a launch reads to a person: "7.2 m/s, level", "6 m/s, 30° up". */
export function launchWords(vx: number, vy: number): string {
  const speed = Math.hypot(vx, vy);
  if (speed < 0.05) return "0 m/s";
  const a = Math.round(deg(Math.atan2(vy, Math.abs(vx))));
  const way = a === 0 ? "level" : a > 0 ? `${a}° up` : `${-a}° down`;
  return `${short(speed, 1)} m/s, ${way}${vx < -0.05 ? ", to the left" : ""}`;
}

/** Just the speed, for labelling a kept path. */
export const speedWords = (vx: number, vy: number) => `${short(Math.hypot(vx, vy), 1)} m/s`;

/** Metres along a surface (from its 'from' end) nearest a point, kept on it. */
export function alongSurface(s: SurfaceSetup, x: number, y: number): number {
  const { ux, uy, len } = upOf(s);
  const k = (x - s.ax) * ux + (y - s.ay) * uy;
  return Math.round(Math.min(len, Math.max(0, k)) * 100) / 100;
}

/** The angle (whole degrees, −90…90) of a surface tilted about its 'from' end towards a point. Angles go right from 'from'. */
export function tiltTo(s: SurfaceSetup, x: number, y: number): number {
  const a = deg(Math.atan2(y - s.ay, Math.max(1e-6, x - s.ax)));
  return Math.max(-90, Math.min(90, Math.round(a)));
}
