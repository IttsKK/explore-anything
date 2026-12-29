import { drawIn, fadeIn } from "@explore/kit-core";

/** Curves come on one after another: this far apart, all within this span, each drawing for this long. */
const STEP = 650;
const SPAN = 1600;
const DRAW = 800;

/**
 * Brings a board's things on one after another, so a learner can see what each part is:
 * each stroke (a curve) draws in, then its label fades in beside it as it finishes, then
 * the next; everything else (points, marks, other words) comes in once they're all drawn.
 * Without `only` (a first build) the frame drawn before the first stroke (grid, axes, their
 * words) is already there; with it, just what it lets through comes in. Returns when the
 * last stroke has finished.
 */
export function enterInOrder(board: JXG.Board, strokes: SVGElement[], start: number, only?: (node: Element) => boolean): number {
  const isStroke = new Set<Element>(strokes);
  const step = strokes.length > 1 ? Math.min(STEP, SPAN / (strokes.length - 1)) : 0;
  let i = -1;
  let labelled = true;
  const rest: Element[] = [];
  for (const obj of board.objectsList as JXG.GeometryElement[]) {
    const node = obj.rendNode as unknown as Element | undefined;
    if (!node) continue;
    if (isStroke.has(node)) {
      i++;
      labelled = false;
      drawIn(node as unknown as SVGGeometryElement, { delay: start + i * step, duration: DRAW });
      continue;
    }
    if (only ? !only(node) : i < 0) continue;
    if (!labelled && obj.elType === "text") {
      labelled = true; // the curve's own name, created right after it
      fadeIn(node, { delay: start + i * step + DRAW * 0.75, duration: 350 });
      continue;
    }
    rest.push(node);
  }
  const done = start + Math.max(0, i) * step + (i >= 0 ? DRAW : 0);
  for (const node of rest) fadeIn(node, { delay: done, duration: 400 });
  return done;
}
