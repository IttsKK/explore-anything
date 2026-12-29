import { upOf, type BodySetup, type Setup } from "./setup.ts";

/**
 * How big a body is drawn. Bodies are drawn to scale unless that makes them
 * too small to read: then a body is drawn at least MIN_PX across (a sheet at
 * least MIN_SHEET_PX wide and MIN_THICK_PX thick), keeping its shape. Its
 * position, path and collisions stay true; only the drawing grows (the model
 * statement says so). A grown body is lifted off whatever it rests on, so it
 * never sinks into the ground, a ramp or a planet.
 */

export const MIN_PX = 14;
export const MIN_SHEET_PX = 24;
export const MIN_THICK_PX = 5;

/** The body as drawn: the same body with its width and height (in metres) grown to stay readable at k px per metre. */
export function drawnBody(b: BodySetup, k: number): BodySetup {
  const wpx = b.w * k;
  const least = b.shape === "sheet" ? MIN_SHEET_PX : MIN_PX;
  const grow = Math.max(1, least / Math.max(wpx, 1e-9));
  const hpx = Math.max(b.shape === "sheet" ? MIN_THICK_PX : MIN_PX, b.h * k * grow);
  if (grow === 1 && hpx <= b.h * k) return b;
  return { ...b, w: (wpx * grow) / k, h: hpx / k };
}

/**
 * Where to draw a body's centre (metres) so its drawn outline stays clear of
 * the ground, the surfaces and the planets its true outline is clear of. Only
 * a grown body moves, and only when it is closer to one of them than its drawn
 * half-height: so it glides into place as it lands rather than jumping.
 */
export function liftedOff(setup: Setup, true_: BodySetup, drawn: BodySetup, x: number, y: number): { x: number; y: number } {
  const extra = drawn.h / 2 - true_.h / 2;
  if (extra <= 1e-12) return { x, y };
  const half = drawn.h / 2;
  if (setup.ground && y >= setup.ground.y) y = Math.max(y, setup.ground.y + half);
  for (const s of setup.surfaces) {
    const { nx, ny, ux, uy, len } = upOf(s);
    const along = (x - s.ax) * ux + (y - s.ay) * uy;
    if (along < 0 || along > len) continue;
    const d = (x - s.ax) * nx + (y - s.ay) * ny;
    if (d >= 0 && d < half) {
      x += nx * (half - d);
      y += ny * (half - d);
    }
  }
  for (const a of setup.attractors) {
    const dx = x - a.x;
    const dy = y - a.y;
    const r = Math.hypot(dx, dy);
    if (r > 1e-9 && r >= a.radius && r < a.radius + half) {
      x = a.x + (dx / r) * (a.radius + half);
      y = a.y + (dy / r) * (a.radius + half);
    }
  }
  return { x, y };
}
