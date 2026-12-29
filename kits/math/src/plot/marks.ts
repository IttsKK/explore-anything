import type JXG from "jsxgraph";
import { drawingPart } from "../shared/jsx/parts.ts";
import type { Candidate, Labels } from "../shared/jsx/labels.ts";
import { toneColor, type Palette } from "../shared/jsx/palette.ts";
import { compass, toward, type XY } from "../shared/jsx/place.ts";
import { label, quiet } from "../shared/jsx/scene.ts";
import type { Fn1 } from "./math.ts";
import type { PlotDisplay, PlotState } from "./spec.ts";
import { isMath } from "../shared/jsx/words.ts";

const PRIORITY = { data: 2, note: 3 };
/** Data dots: small, so a couple of hundred still read as a cloud rather than a blot. */
const DOT = 3.5;
const RING = 16;


/** Within the ranges (a hair of slack, so a dot on the edge still shows). */
function inView(state: PlotState, x: number, y: number): boolean {
  const [x0, x1] = state.xRange;
  const [y0, y1] = state.yRange;
  const sx = (x1 - x0) * 1e-6;
  const sy = (y1 - y0) * 1e-6;
  return Number.isFinite(x) && Number.isFinite(y) && x >= x0 - sx && x <= x1 + sx && y >= y0 - sy && y <= y1 + sy;
}

/** Spots all round a point, `first` direction first, a ring further out each gap. */
function around(board: JXG.Board, at: () => XY, first: XY, gaps: number[]): Candidate[] {
  return gaps.flatMap((gap) => compass(first).map((dir): Candidate => (size) => toward(board, at, () => dir, gap, size)));
}

/**
 * Scatter data. Each set is one path of tiny round dots (a few hundred SVG
 * circles would each cost an element and an update), rebuilt from `now()` so
 * live values move them. Dots outside the ranges are left out rather than clipped.
 */
export function drawData(board: JXG.Board, p: Palette, state: PlotState, display: PlotDisplay, now: () => PlotState, labels: Labels): JXG.Curve[] {
  return state.data.map((set, i) => {
    drawingPart(board, `data${i}`);
    const color = toneColor(p, set.tone);
    const pts = () => (now().data[i] ?? set).points;
    const dots = board.create("curve", [[], []], { ...quiet, fixed: true, layer: 8, fillColor: color, fillOpacity: 1, strokeColor: p.raised, strokeWidth: 1 }) as JXG.Curve;
    dots.updateDataArray = function () {
      const xs: number[] = [];
      const ys: number[] = [];
      const rx = DOT / board.unitX;
      const ry = DOT / board.unitY;
      for (const [x, y] of pts()) {
        if (!inView(state, x, y)) continue;
        for (let k = 0; k <= RING; k++) {
          const a = (k / RING) * 2 * Math.PI;
          xs.push(x + rx * Math.cos(a));
          ys.push(y + ry * Math.sin(a));
        }
        xs.push(Number.NaN);
        ys.push(Number.NaN);
      }
      this.dataX = xs;
      this.dataY = ys;
    };
    set.points.forEach((_, k) => labels.dot(() => {
      const [x, y] = pts()[k] ?? [Number.NaN, Number.NaN];
      return { x, y };
    }, DOT + 2));
    if (display.labels && set.label) {
      // Beside the set's rightmost visible point: up and to the right first, out of the cloud.
      const end = (): XY => {
        const shown = pts().filter(([x, y]) => inView(state, x, y));
        const last = shown.reduce<[number, number] | undefined>((m, q) => (!m || q[0] > m[0] ? q : m), undefined);
        return last ? { x: last[0], y: last[1] } : { x: Number.NaN, y: Number.NaN };
      };
      labels.text(around(board, end, { x: 0.7, y: 0.7 }, [8, 22]), set.label, label("exa-name", color, 13), PRIORITY.data);
    }
    return dots;
  });
}

/** Short notes pinned to the graph: centred on their spot if it's clear, else just beside it. */
export function drawNotes(board: JXG.Board, p: Palette, state: PlotState, now: () => PlotState, labels: Labels): void {
  state.notes.forEach((n, i) => {
    drawingPart(board, `note${i}`);
    const at = (): XY => {
      const cur = now().notes[i] ?? n;
      return { x: cur.x, y: cur.y };
    };
    const centre: Candidate = () => [() => at().x, () => at().y];
    const math = isMath(n.text);
    const spots = [centre, ...around(board, at, { x: 0, y: 1 }, [4, 14])];
    // On a categorical plot a note belongs to its band (or cell): it stays inside, wrapping to fit.
    const cell = () => cellAt(now(), at());
    // In a cell it may also take the cell's middle, top or bottom; with no clear spot at all it gives way rather than cover something.
    const inCell = (fx: (c: Cell) => number, fy: (c: Cell) => number): Candidate => () => [() => fx(cell() ?? { l: 0, r: 0, b: 0, t: 0 }), () => fy(cell() ?? { l: 0, r: 0, b: 0, t: 0 })];
    const mid = (a: number, b: number) => (a + b) / 2;
    const cellSpots = [inCell((c) => mid(c.l, c.r), (c) => c.b), inCell((c) => mid(c.l, c.r), (c) => c.t), inCell((c) => mid(c.l, c.r), (c) => mid(c.b, c.t))];
    const style = label(math ? "exa-math" : "exa-text", toneColor(p, n.tone), math ? 15 : 12.5);
    const text = cell() ? labels.text([...spots, ...cellSpots].map((c) => within(board, c, cell)), n.text, style, PRIORITY.note, true) : labels.text(spots, n.text, style, PRIORITY.note);
    if (cell()) labels.wrap(text, () => {
      const c = cell();
      return c ? (c.r - c.l) * board.unitX - 2 * CELL_PAD : Infinity;
    });
  });
}

/** Room kept between a note and its cell's dividers, in pixels. */
const CELL_PAD = 6;

interface Cell {
  l: number;
  r: number;
  b: number;
  t: number;
}

/**
 * The band of each categorical axis that (x, y) falls in, as a box in board units: a cell of
 * the grid when both axes are named, a column or row when one is. Undefined on a numeric plot.
 */
export function cellAt(state: PlotState, { x, y }: XY): Cell | undefined {
  if (!state.xCategories && !state.yCategories) return undefined;
  const band = (v: number, [lo, hi]: [number, number], names?: string[]): [number, number] => {
    if (!names) return [lo, hi];
    const w = (hi - lo) / names.length;
    const k = Math.min(names.length - 1, Math.max(0, Math.floor((v - lo) / w)));
    return [lo + k * w, lo + (k + 1) * w];
  };
  const [l, r] = band(x, state.xRange, state.xCategories);
  const [b, t] = band(y, state.yRange, state.yCategories);
  return { l, r, b, t };
}

/** A spot moved just enough that a label of its size stays inside its cell. */
function within(board: JXG.Board, spot: Candidate, cell: () => Cell | undefined): Candidate {
  return (size) => {
    const [x, y] = spot(size);
    const keep = (v: number, lo: number, hi: number, half: number) => (hi - lo <= 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, v)));
    return [
      () => {
        const c = cell();
        return c ? keep(x(), c.l, c.r, (size()[0] / 2 + CELL_PAD) / board.unitX) : x();
      },
      () => {
        const c = cell();
        return c ? keep(y(), c.b, c.t, (size()[1] / 2 + CELL_PAD) / board.unitY) : y();
      },
    ];
  };
}

/**
 * Open or closed dots at the ends of a function's domain, as in a piecewise
 * definition. They follow live domain ends; outside the ranges they hide.
 */
export function drawEnds(board: JXG.Board, p: Palette, state: PlotState, now: () => PlotState, fns: () => Fn1[], labels: Labels): void {
  state.functions.forEach((f, i) => {
    drawingPart(board, `fn${i}`);
    if (!f.domain || !f.ends) return;
    f.ends.forEach((kind, k) => {
      if (kind === "none") return;
      const color = toneColor(p, f.tone);
      const at = (): XY => {
        const d = now().functions[i]?.domain ?? f.domain!;
        const x = d[k]!;
        const y = fns()[i]!(x);
        return inView(state, x, y) ? { x, y } : { x: Number.NaN, y: Number.NaN };
      };
      const open = kind === "open";
      board.create("point", [() => at().x, () => at().y], {
        ...quiet,
        fixed: true,
        name: "",
        withLabel: false,
        face: "o",
        size: 4.5,
        fillColor: open ? p.raised : color,
        strokeColor: color,
        strokeWidth: 2,
      });
      labels.dot(at, 7);
    });
  });
}
