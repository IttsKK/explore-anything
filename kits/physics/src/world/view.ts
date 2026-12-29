import type { Run } from "./run.ts";
import { DT } from "./run.ts";
import type { Setup } from "./setup.ts";

/** A window onto the world in metres, already shaped to the panel (equal scale both ways). */
export interface Window {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Maps metres to px inside a box of the panel. */
export interface Mapper {
  k: number;
  px(x: number): number;
  py(y: number): number;
  mx(px: number): number;
  my(py: number): number;
}

interface Bounds {
  l: number;
  r: number;
  b: number;
  t: number;
}

const grow = (bx: Bounds, x: number, y: number, pad = 0) => {
  bx.l = Math.min(bx.l, x - pad);
  bx.r = Math.max(bx.r, x + pad);
  bx.b = Math.min(bx.b, y - pad);
  bx.t = Math.max(bx.t, y + pad);
};

/** What's worth seeing: the setup, and where its runs go up to `until` (not far beyond the setup). */
export function fitBounds(setup: Setup, runs: Run[], until: number): Bounds {
  const bx: Bounds = { l: Infinity, r: -Infinity, b: Infinity, t: -Infinity };
  for (const b of setup.bodies) grow(bx, b.x, b.y, Math.max(b.w, b.h) / 2);
  for (const s of setup.surfaces) {
    grow(bx, s.ax, s.ay);
    grow(bx, s.bx, s.by);
  }
  for (const a of setup.attractors) grow(bx, a.x, a.y, a.radius);
  if (setup.ground) grow(bx, bx.l, setup.ground.y);
  // Runs can fly far; follow them only so far, and show the rest with edge markers.
  const span = Math.max(bx.r - bx.l, bx.t - bx.b, 1);
  const reach = { l: bx.l - span * 2, r: bx.r + span * 2, b: bx.b - span * 2, t: bx.t + span * 2 };
  const last = Math.round(until / DT);
  for (const run of runs) {
    run.setup.bodies.forEach((b, i) => {
      const pad = Math.max(b.w, b.h) / 2;
      for (let f = 0; f <= Math.min(last, run.frames - 1); f += 6) {
        const x = Math.min(reach.r, Math.max(reach.l, run.at(f, i, 0)));
        const y = Math.min(reach.t, Math.max(reach.b, run.at(f, i, 1)));
        grow(bx, x, y, pad);
      }
    });
  }
  return bx;
}

/** Shapes bounds to a panel w × h: a margin round them, room under the ground, equal scale, and the ground kept low. */
export function windowFor(bx: Bounds, w: number, h: number, ground: number | null): Window {
  let { l, r, b, t } = bx;
  const minSpan = 1;
  if (r - l < minSpan) [l, r] = [(l + r) / 2 - minSpan / 2, (l + r) / 2 + minSpan / 2];
  if (t - b < minSpan) [b, t] = [(b + t) / 2 - minSpan / 2, (b + t) / 2 + minSpan / 2];
  const padX = (r - l) * 0.1;
  const padY = (t - b) * 0.12;
  l -= padX;
  r += padX;
  t += padY;
  b -= ground === null ? padY : 0;
  if (ground !== null) b = Math.min(b, ground) - (t - b) * 0.1;
  const k = Math.min(w / (r - l), h / (t - b));
  const extraX = w / k - (r - l);
  const extraY = h / k - (t - b);
  l -= extraX / 2;
  r += extraX / 2;
  // Spare height is shared above and below, but with a ground no more than a sixth of the
  // window goes under it: the ground stays low and the sky gets the rest.
  if (ground !== null) {
    const height = h / k;
    const under = Math.min(extraY / 2, Math.max(0, height / 6 - (ground - b)));
    b -= under;
    t += extraY - under;
  } else {
    b -= extraY / 2;
    t += extraY / 2;
  }
  return { x0: l, x1: r, y0: b, y1: t };
}

/** A written view, shown whole and centred, widened one way to keep the scale equal. */
export function windowOf(view: { x: [number, number]; y: [number, number] }, w: number, h: number): Window {
  const [l, r] = view.x[0] < view.x[1] ? view.x : [view.x[1], view.x[0]];
  const [b, t] = view.y[0] < view.y[1] ? view.y : [view.y[1], view.y[0]];
  const k = Math.min(w / (r - l || 1), h / (t - b || 1));
  const ex = w / k - (r - l);
  const ey = h / k - (t - b);
  return { x0: l - ex / 2, x1: r + ex / 2, y0: b - ey / 2, y1: t + ey / 2 };
}

/** Metres to px for a window drawn in the box (left, top, w, h). */
export function mapper(win: Window, left: number, top: number, w: number, h: number): Mapper {
  const k = w / (win.x1 - win.x0 || 1);
  return {
    k,
    px: (x) => left + (x - win.x0) * k,
    py: (y) => top + h - (y - win.y0) * k,
    mx: (px) => win.x0 + (px - left) / k,
    my: (py) => win.y0 + (top + h - py) / k,
  };
}

/** A round length for the scale bar: about a fifth of the width. */
export function scaleBar(win: Window): number {
  const target = (win.x1 - win.x0) / 5;
  const mag = 10 ** Math.floor(Math.log10(target));
  return [1, 2, 5, 10].map((m) => m * mag).filter((s) => s <= target).at(-1) ?? mag;
}
