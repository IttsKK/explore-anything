import { short } from "@explore/kit-core";
import { drawingPart } from "../shared/jsx/parts.ts";
import type JXG from "jsxgraph";
import type { Candidate, Labels } from "../shared/jsx/labels.ts";
import type { Palette } from "../shared/jsx/palette.ts";
import { label, quiet } from "../shared/jsx/scene.ts";
import type { NumberlineDisplay, NumberlineState } from "./spec.ts";

const px = (board: JXG.Board, n: number) => n / board.unitY;

/** The line itself, with a tick at every step and as many numbers as fit. Returns the line, for markers to slide on. */
export function drawLine(board: JXG.Board, p: Palette, state: NumberlineState, display: NumberlineDisplay, labels: Labels): JXG.Line {
  const [lo, hi] = state.range;
  const line = board.create("segment", [[lo, 0], [hi, 0]], { ...quiet, fixed: true, strokeColor: p.axis, strokeWidth: p.stroke2, lineCap: "round" }) as JXG.Line;
  labels.segment(() => [{ x: lo, y: 0 }, { x: hi, y: 0 }]);
  const numbers: { k: number; text: JXG.Text }[] = [];
  for (let k = Math.ceil(lo / state.step - 1e-9); k * state.step <= hi + 1e-9; k++) {
    const v = k * state.step;
    const zero = k === 0;
    board.create("segment", [[v, () => -px(board, zero ? 8 : 5)], [v, () => px(board, zero ? 8 : 5)]], { ...quiet, fixed: true, strokeColor: zero ? p.muted : p.axis, strokeWidth: p.stroke1 });
    if (display.numbers) numbers.push({ k, text: board.create("text", [v, () => -px(board, 14), short(v)], label("exa-tick", p.muted, 12, { anchorX: "middle", anchorY: "top" })) as JXG.Text });
  }
  // Too many to fit side by side: number every 2nd, 5th, 10th… tick instead, so they never run together.
  labels.prepare(() => {
    const widest = Math.max(8, ...numbers.map(({ text }) => sizeOf(text)[0]));
    const stride = numberStride(state.step * board.unitX, widest);
    for (const { k, text } of numbers) text.setAttribute({ visible: k % stride === 0 });
  });
  labels.avoid(() => numbers.map(({ text }) => text));
  return line;
}

/** The least room between two numbers on the line, in pixels. */
const NUMBER_GAP = 10;

/** Every how many ticks a number fits, for ticks `gap` pixels apart and numbers up to `widest` pixels wide. */
export function numberStride(gap: number, widest: number): number {
  for (const stride of [1, 2, 5, 10, 20, 50, 100]) if (stride * gap >= widest + NUMBER_GAP) return stride;
  return 100;
}

const sizeOf = (text: JXG.Text): [number, number] => (text as unknown as { size?: [number, number] }).size ?? [0, 0];

/** Intervals: a thick band on the line, closed ends filled, open ends hollow. */
export function drawIntervals(board: JXG.Board, p: Palette, state: NumberlineState, labels: Labels): void {
  for (const i of state.intervals) {
    labels.segment(() => [{ x: i.from, y: 0 }, { x: i.to, y: 0 }]);
    board.create("segment", [[i.from, 0], [i.to, 0]], { ...quiet, fixed: true, strokeColor: p.accent, strokeOpacity: 0.45, strokeWidth: 8, lineCap: "butt" });
    for (const [v, closed] of [[i.from, i.includeFrom], [i.to, i.includeTo]] as const) {
      board.create("point", [v, 0], { ...quiet, fixed: true, name: "", size: 5, face: "o", fillColor: closed ? p.accent : p.raised, strokeColor: p.accent, strokeWidth: 2 });
      labels.dot(() => ({ x: v, y: 0 }), 7);
    }
  }
}

/** Jumps: arcs above the line from a value by an amount, with an arrowhead and a label. Returns their strokes. */
export function drawJumps(board: JXG.Board, p: Palette, state: NumberlineState, labels: Labels): SVGElement[] {
  return state.jumps.map((j) => {
    const height = () => px(board, 34);
    // The arc starts and ends a little above the line, so its arrowhead isn't hidden under a marker.
    const lift = () => px(board, 9);
    const y = (t: number) => lift() + (height() - lift()) * Math.sin(Math.PI * t);
    const arc = board.create("curve", [(t: number) => j.from + j.by * t, y, 0, 1], {
      ...quiet,
      fixed: true,
      strokeColor: p.accent,
      strokeWidth: p.stroke2,
      lastArrow: { type: 2, size: 9 },
    }) as JXG.Curve;
    labels.curve((x) => y((x - j.from) / j.by), Math.min(j.from, j.from + j.by), Math.max(j.from, j.from + j.by));
    const top = (size: () => [number, number]) => () => height() + px(board, 4 + size()[1] / 2);
    if (j.label) labels.text([(size) => [() => j.from + j.by / 2, top(size)]], j.label, label("exa-value", p.accent, 13), PRIORITY.jump);
    return arc.rendNode as unknown as SVGElement;
  });
}

/** -1 if a jump starts rightward (or ends leftward) here, so the label goes left; 1 for the mirror case; 0 otherwise. */
export function sideAwayFromJumps(state: NumberlineState, value: number): -1 | 0 | 1 {
  const near = (a: number) => Math.abs(a - value) < 1e-6;
  let left = false;
  let right = false;
  for (const j of state.jumps) {
    const lo = Math.min(j.from, j.from + j.by);
    const hi = Math.max(j.from, j.from + j.by);
    if (near(lo)) left = true;
    if (near(hi)) right = true;
  }
  return left === right ? 0 : left ? -1 : 1;
}

/** Markers slide along the line; the hidden answer appears once revealed. */
export function drawMarkers(board: JXG.Board, p: Palette, state: NumberlineState, line: JXG.Line, labels: Labels): Map<string, JXG.Point> {
  const markers = new Map<string, JXG.Point>();
  for (const m of state.markers) {
    drawingPart(board, m.id);
    const attrs = { ...quiet, name: "", size: 8, face: "o", fillColor: m.draggable ? p.accent : p.ink, strokeColor: p.raised, strokeWidth: 2.5, fixed: !m.draggable };
    const point = (m.draggable ? board.create("glider", [m.value, 0, line], attrs) : board.create("point", [m.value, 0], attrs)) as JXG.Point;
    markers.set(m.id, point);
    const at = () => point.X();
    labels.dot(() => ({ x: at(), y: 0 }), 11);
    if (m.label) labels.text(above(board, at, sideAwayFromJumps(state, m.value)), m.label, label("exa-name", m.draggable ? p.accent : p.ink, 15), PRIORITY.marker);
  }
  drawingPart(board, undefined);
  if (state.answer && state.revealed) {
    const a = state.answer;
    board.create("point", [a.value, 0], { ...quiet, fixed: true, name: "", size: 7, face: "o", fillColor: p.ok, strokeColor: p.raised, strokeWidth: 2.5 });
    labels.dot(() => ({ x: a.value, y: 0 }), 10);
    labels.text(above(board, () => a.value, 0), a.label ?? short(a.value), label("exa-name", p.ok, 15), PRIORITY.marker);
  }
  return markers;
}

/** Jump labels sit on their arcs, so they're placed first; marker names fit around them. */
const PRIORITY = { jump: 0, marker: 1 };

/** How far above the line a marker's name sits, in pixels: its first row, then a second row for crowded spots. */
const ROW = 16;
const ROW_GAP = 4;

/**
 * Spots above a marker: centred, then to one side (`side` first, away from a
 * jump arc), then the same again a row higher for when neighbours crowd in.
 */
function above(board: JXG.Board, at: () => number, side: -1 | 0 | 1): Candidate[] {
  const order = side < 0 ? [-1, 0, 1] : side > 0 ? [1, 0, -1] : [0, 1, -1];
  const spots: Candidate[] = [];
  for (const row of [0, 1])
    for (const s of order)
      spots.push((size) => [
        () => at() + (s * (size()[0] / 2 + 6)) / board.unitX,
        () => px(board, ROW + row * (size()[1] + ROW_GAP) + size()[1] / 2),
      ]);
  return spots;
}
