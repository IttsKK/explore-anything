import { short } from "@explore/kit-core";
import { drawingPart } from "../shared/jsx/parts.ts";
import type JXG from "jsxgraph";
import { toneColor, type Palette } from "../shared/jsx/palette.ts";
import type { Candidate, Labels } from "../shared/jsx/labels.ts";
import { besideLine, compass, toward, type XY } from "../shared/jsx/place.ts";
import { label, quiet } from "../shared/jsx/scene.ts";
import { gridLines, transform, type Pair } from "./measure.ts";
import type { VectorsDisplay, VectorsState } from "./spec.ts";

type Coord = () => number;

const ORIGIN = () => ({ x: 0, y: 0 });
const xy = (p: JXG.Point) => ({ x: p.X(), y: p.Y() });

/** Which labels choose their spot first: names, then numbers. */
const PRIORITY = { name: 0, basis: 0, value: 1, sum: 2 };

/** Eight spots around a tip, starting straight on past it (away from `from`) and turning both ways. */
function pastTip(board: JXG.Board, tip: () => XY, from: () => XY, gap: number): Candidate[] {
  const dir = () => ({ x: (tip().x - from().x) * board.unitX, y: (tip().y - from().y) * board.unitY });
  // A second ring further out, for when other arrows crowd the tip.
  return [gap, gap + 14].flatMap((g) => Array.from({ length: 8 }, (_, k): Candidate => (size) => toward(board, tip, () => compass(dir())[k]!, g, size)));
}

/**
 * Beside a vector's middle (or a little either way along it), clear of it, on its left first, then
 * its right. "Left" is where it was a moment ago: a vector that reverses (scaled through zero)
 * keeps its label on the same side of the screen instead of flipping it across.
 */
function besideArrow(board: JXG.Board, tail: () => XY, tip: () => XY): Candidate[] {
  let last: XY | undefined;
  const left = (): XY => {
    const n = { x: -(tip().y - tail().y) * board.unitY, y: (tip().x - tail().x) * board.unitX };
    const len = Math.hypot(n.x, n.y);
    if (len < 1e-9) return last ?? { x: 0, y: 1 };
    const flip = last && n.x * last.x + n.y * last.y < 0 ? -1 : 1;
    last = { x: (flip * n.x) / len, y: (flip * n.y) / len };
    return last;
  };
  const right = (): XY => ({ x: -left().x, y: -left().y });
  return [0.5, 0.35, 0.65].flatMap((t) => {
    const at = () => ({ x: tail().x + (tip().x - tail().x) * t, y: tail().y + (tip().y - tail().y) * t });
    return [(size) => besideLine(board, at, left, 5, size), (size) => besideLine(board, at, right, 5, size)] as Candidate[];
  });
}

/** An arrow from tail to tip, ending in a rounded arrowhead. */
function arrow(board: JXG.Board, tail: [Coord, Coord] | Pair | JXG.Point, tip: [Coord, Coord] | JXG.Point, color: string, width: number, opacity = 1): JXG.Line {
  return board.create("segment", [tail, tip], {
    ...quiet,
    fixed: true,
    strokeColor: color,
    strokeOpacity: opacity,
    strokeWidth: width,
    lineCap: "round",
    lastArrow: { type: 2, size: 4 },
  }) as JXG.Line;
}

/**
 * The tip a learner drags: a soft halo under the arrowhead, so the arrow stays
 * crisp but it's clear where to grab. Fixed tips get no point at all.
 */
function tip(board: JXG.Board, at: Pair, color: string, draggable: boolean, snap: number): JXG.Point {
  return board.create("point", at, {
    ...quiet,
    name: "",
    withLabel: false,
    size: draggable ? 11 : 0,
    face: "o",
    fillColor: color,
    fillOpacity: draggable ? 0.18 : 0,
    strokeWidth: 0,
    layer: 6,
    fixed: !draggable,
    snapToGrid: draggable && snap > 0,
    snapSizeX: snap,
    snapSizeY: snap,
  }) as JXG.Point;
}

export interface Drawn {
  tips: Map<string, JXG.Point>;
  strokes: SVGElement[];
}

/** Each vector as an arrow from its tail, named beside its middle, with its components past the tip if asked. */
export function drawVectors(board: JXG.Board, p: Palette, state: VectorsState, display: VectorsDisplay, labels: Labels): Drawn {
  const tips = new Map<string, JXG.Point>();
  const strokes: SVGElement[] = [];
  for (const v of state.vectors) {
    drawingPart(board, v.id);
    const [fx, fy] = v.from ?? [0, 0];
    const color = toneColor(p, v.tone);
    const end = tip(board, [fx + v.x, fy + v.y], color, v.draggable, display.snap);
    tips.set(v.id, end);
    strokes.push(arrow(board, [fx, fy], end, color, p.stroke).rendNode as unknown as SVGElement);
    const tail = () => ({ x: fx, y: fy });
    labels.segment(() => [tail(), xy(end)]);
    labels.dot(() => xy(end), v.draggable ? 11 : 6);
    if (display.labels) labels.text(besideArrow(board, tail, () => xy(end)), v.label ?? v.id, label("exa-math", color, 17), PRIORITY.name);
    if (display.components) {
      labels.text(pastTip(board, () => xy(end), tail, 8), () => `(${short(end.X() - fx)}, ${short(end.Y() - fy)})`, label("exa-value", p.muted, 12.5), PRIORITY.value);
    }
  }
  drawingPart(board, undefined);
  return { tips, strokes };
}

/** Vectors laid tip to tail (faint), and their sum from the origin. */
export function drawSum(board: JXG.Board, p: Palette, state: VectorsState, display: VectorsDisplay, tips: Map<string, JXG.Point>, labels: Labels): SVGElement[] {
  const parts = state.vectors.map((v) => {
    const t = tips.get(v.id)!;
    const [fx, fy] = v.from ?? [0, 0];
    return { x: () => t.X() - fx, y: () => t.Y() - fy };
  });
  const upTo = (n: number) => ({ x: () => parts.slice(0, n).reduce((s, q) => s + q.x(), 0), y: () => parts.slice(0, n).reduce((s, q) => s + q.y(), 0) });
  const strokes: SVGElement[] = [];
  for (let i = 1; i < parts.length; i++) {
    const before = upTo(i);
    const after = upTo(i + 1);
    strokes.push(arrow(board, [before.x, before.y], [after.x, after.y], p.muted, p.stroke2, 0.55).rendNode as unknown as SVGElement);
    labels.segment(() => [{ x: before.x(), y: before.y() }, { x: after.x(), y: after.y() }]);
  }
  const sum = upTo(parts.length);
  strokes.push(arrow(board, [0, 0], [sum.x, sum.y], p.ok, p.stroke).rendNode as unknown as SVGElement);
  const at = (): XY => ({ x: sum.x(), y: sum.y() });
  labels.segment(() => [ORIGIN(), at()]);
  labels.dot(at, 6);
  if (display.labels) labels.text(pastTip(board, at, ORIGIN, 8), () => `sum (${short(sum.x())}, ${short(sum.y())})`, label("exa-value", p.ok, 12.5), PRIORITY.sum);
  return strokes;
}

export interface Basis {
  i: JXG.Point;
  j: JXG.Point;
  strokes: SVGElement[];
}

/** The plane under [[a, b], [c, d]]: its grid carried along, and the basis vectors î and ĵ. */
export function drawMatrix(board: JXG.Board, p: Palette, state: VectorsState, display: VectorsDisplay, labels: Labels): Basis {
  const m = state.matrix!;
  const i = tip(board, [m.a, m.c], p.ok, m.draggable, display.snap);
  const j = tip(board, [m.b, m.d], p.accent, m.draggable, display.snap);
  const now = () => ({ a: i.X(), b: j.X(), c: i.Y(), d: j.Y() });
  const reach = Math.ceil(Math.max(...state.xRange.map(Math.abs), ...state.yRange.map(Math.abs))) + 2;
  for (const [from, to] of gridLines(reach)) {
    const end = (q: Pair): [Coord, Coord] => [() => transform(now(), q)[0], () => transform(now(), q)[1]];
    board.create("segment", [end(from), end(to)], { ...quiet, fixed: true, strokeColor: p.accent, strokeOpacity: 0.2, strokeWidth: p.stroke1 });
  }
  const strokes = [arrow(board, [0, 0], i, p.ok, p.stroke), arrow(board, [0, 0], j, p.accent, p.stroke)].map((a) => a.rendNode as unknown as SVGElement);
  for (const [point, name, color] of [[i, "î", p.ok], [j, "ĵ", p.accent]] as const) {
    labels.segment(() => [ORIGIN(), xy(point)]);
    labels.dot(() => xy(point), m.draggable ? 11 : 6);
    labels.text(pastTip(board, () => xy(point), ORIGIN, 6), name, label("exa-math", color, 18), PRIORITY.basis);
  }
  return { i, j, strokes };
}

