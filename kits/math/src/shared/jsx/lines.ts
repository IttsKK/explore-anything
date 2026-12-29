import type JXG from "jsxgraph";
import type { XY } from "./place.ts";

/** What labels keep off, in board units: curves y = f(x), polylines (a sampled circle), straight pieces. */
export interface Strokes {
  curves: { f: (x: number) => number; x0: number; x1: number }[];
  polylines: (() => XY[])[];
  segments: (() => [XY, XY])[];
}

/** A point in board units, in pixels on the board as it's drawn now. */
export function toPixels(board: JXG.Board, p: XY): XY {
  const o = board.origin.scrCoords as number[];
  return { x: o[1]! + p.x * board.unitX, y: o[2]! - p.y * board.unitY };
}

/** Every line to avoid, as pixel segments. Curves are sampled; jumps across asymptotes are left out. */
export function pixelLines(board: JXG.Board, { curves, polylines, segments }: Strokes): [XY, XY][] {
  const out: [XY, XY][] = [];
  const px = (p: XY) => toPixels(board, p);
  const height = board.canvasHeight;
  for (const { f, x0, x1 } of curves) {
    const n = 240;
    let prev: XY | undefined;
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      const y = f(x);
      const p = Number.isFinite(y) ? px({ x, y }) : undefined;
      if (p && prev && Math.abs(p.y - prev.y) < height) out.push([prev, p]);
      prev = p;
    }
  }
  for (const line of polylines) {
    const pts = line().map(px);
    for (let i = 1; i < pts.length; i++) out.push([pts[i - 1]!, pts[i]!]);
  }
  for (const s of segments) {
    const [a, b] = s();
    out.push([px(a), px(b)]);
  }
  // Undefined stretches (a curve's gaps, a hidden end) are gaps, not lines; they'd poison every score.
  return out.filter(([a, b]) => Number.isFinite(a.x + a.y + b.x + b.y));
}
