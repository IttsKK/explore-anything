import { short } from "@explore/kit-core";
import { colNumber, rowNumber, type Addressing } from "./grid.ts";
import type { GridShape, HandleShape } from "./kinds.ts";
import type { XY } from "./matrix.ts";

/**
 * Dragging a handle, in the drawing's units. An axis written as a bare lesson value is
 * free; one written as a number stays put. Snapping is to a step, or to a grid's cells.
 */

export interface Freedom {
  x: boolean;
  y: boolean;
  angle: boolean;
}

export interface Moved {
  patch: { x?: number; y?: number; angle?: number };
  /** With a grid snap: the cell, counted from the grid's corner. */
  cell?: { row: number; col: number };
}

/** The cell of `g` under point p, as (r from top, c from left), clamped to the grid. */
export function cellUnder(g: GridShape, yUp: boolean, p: XY): { r: number; c: number } {
  const c = Math.floor((p.x - g.x) / g.cell);
  const fromTop = yUp ? g.y + g.rows * g.cell - p.y : p.y - g.y;
  const r = Math.floor(fromTop / g.cell);
  return { r: Math.max(0, Math.min(g.rows - 1, r)), c: Math.max(0, Math.min(g.cols - 1, c)) };
}

export function cellCentre(g: GridShape, yUp: boolean, r: number, c: number): XY {
  const x = g.x + (c + 0.5) * g.cell;
  const y = yUp ? g.y + g.rows * g.cell - (r + 0.5) * g.cell : g.y + (r + 0.5) * g.cell;
  return { x, y };
}

export const addressing = (g: GridShape): Addressing => ({ rows: g.rows, cols: g.cols, from: g.from ?? "top-left", snake: Boolean(g.snake) });

/** The angle nearest `previous` that points the same way, so a dial never spins round on its own. */
export function unwrap(angle: number, previous: number): number {
  return angle + 360 * Math.round((previous - angle) / 360);
}

export function dragTo(h: HandleShape, p: XY, free: Freedom, grid: GridShape | undefined, yUp: boolean): Moved {
  if (h.around) {
    if (!free.angle) return { patch: {} };
    // In the drawing's own units, so it matches where handleAt puts it whichever way y runs.
    let a = unwrap((Math.atan2(p.y - h.around[1], p.x - h.around[0]) * 180) / Math.PI, h.angle ?? 0);
    if (typeof h.snap === "number") a = Math.round(a / h.snap) * h.snap;
    return { patch: { angle: a } };
  }
  const patch: Moved["patch"] = {};
  if (grid) {
    const { r, c } = cellUnder(grid, yUp, p);
    const centre = cellCentre(grid, yUp, r, c);
    if (free.x) patch.x = centre.x;
    if (free.y) patch.y = centre.y;
    const a = addressing(grid);
    const at = cellUnder(grid, yUp, { x: patch.x ?? h.x ?? 0, y: patch.y ?? h.y ?? 0 });
    return { patch, cell: { row: rowNumber(a, at.r), col: colNumber(a, at.c) } };
  }
  const step = typeof h.snap === "number" ? h.snap : 0;
  const snap = (v: number) => (step ? Math.round(v / step) * step : v);
  if (free.x) patch.x = snap(p.x);
  if (free.y) patch.y = snap(p.y);
  return { patch };
}

/** Keyboard: arrows move by the snap step, 1% of the frame, or 5°; Shift moves ten times as far. */
export function nudge(h: HandleShape, key: string, shift: boolean, free: Freedom, frame: readonly [number, number], grid: GridShape | undefined, yUp: boolean): Moved | undefined {
  const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const d = dirs[key];
  if (!d) return undefined;
  const k = shift ? 10 : 1;
  if (h.around) {
    if (!free.angle) return undefined;
    const step = (typeof h.snap === "number" ? h.snap : 5) * k;
    const sign = d[0] + -d[1];
    return { patch: { angle: (h.angle ?? 0) + sign * step } };
  }
  const up = yUp ? -1 : 1;
  if (grid) {
    const here = { x: h.x ?? 0, y: h.y ?? 0 };
    const p = { x: here.x + d[0] * grid.cell * k, y: here.y + d[1] * up * grid.cell * k };
    return dragTo(h, p, free, grid, yUp);
  }
  const step = typeof h.snap === "number" ? h.snap : Math.max(frame[0], frame[1]) / 100;
  const p = { x: (h.x ?? 0) + d[0] * step * k, y: (h.y ?? 0) + d[1] * up * step * k };
  return dragTo(h, p, free, undefined, yUp);
}

/** What the learner did, for the AI: "Moved the subject to (50, 33)". */
export function summary(h: HandleShape, moved: Moved): string {
  const name = h.label ? `the ${h.label.toLowerCase()}` : (h.id ?? "the handle");
  if (moved.patch.angle !== undefined) return `Turned ${name} to ${short(moved.patch.angle, 0)}°`;
  if (moved.cell) return `Moved ${name} to row ${moved.cell.row}, column ${moved.cell.col}`;
  return `Moved ${name} to (${short(moved.patch.x ?? h.x ?? 0, 1)}, ${short(moved.patch.y ?? h.y ?? 0, 1)})`;
}
