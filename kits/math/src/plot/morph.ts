import type { Fn1 } from "./math.ts";
import type { PlotState } from "./spec.ts";

/**
 * How long a curve takes to move to its new place (ms), and its easing: the same as a value
 * gliding (see the workspace's motion), so a point riding on the curve stays on it. New things come in once it lands.
 */
export const MORPH_MS = 520;

type Curve = PlotState["functions"][number];

/**
 * Which new curves are an old one moved: a curve whose formula wasn't drawn
 * before moves from the old curve it most likely is (same label, then same
 * colour, then same place in the list) instead of drawing in from nothing.
 * A dashed copy of the old formula, left behind, is drawn as it is.
 * Returns, for each moving curve's index, the old curve's function.
 */
export function movedCurves(before: readonly Curve[], beforeFns: readonly Fn1[], after: readonly Curve[]): Map<number, Fn1> {
  const known = new Set(before.map((f) => f.expr));
  const used = new Set<number>();
  const moves = new Map<number, Fn1>();
  after.forEach((f, i) => {
    if (known.has(f.expr) || f.dashed) return;
    const free = (j: number) => !used.has(j) && !before[j]!.dashed && beforeFns[j] !== undefined;
    const pick = [
      before.findIndex((b, j) => free(j) && f.label !== undefined && b.label === f.label),
      before.findIndex((b, j) => free(j) && b.tone === f.tone),
      before.length === after.length && free(i) ? i : -1,
    ].find((j) => j >= 0);
    if (pick === undefined) return;
    used.add(pick);
    moves.set(i, beforeFns[pick]!);
  });
  return moves;
}

/** Eases a curve from where it was to where it's going: t runs 0 → 1. */
export function between(from: Fn1, to: Fn1, t: () => number): Fn1 {
  return (x) => {
    const k = t();
    const a = from(x);
    const b = to(x);
    return Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * k : k < 0.5 ? a : b;
  };
}

export const easeOut = (t: number) => 1 - (1 - t) ** 3;
