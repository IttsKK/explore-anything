import { short } from "@explore/kit-core";
import { drawingPart } from "../shared/jsx/parts.ts";
import type JXG from "jsxgraph";
import type { Candidate, Labels } from "../shared/jsx/labels.ts";
import { toneColor, type Palette } from "../shared/jsx/palette.ts";
import { label, quiet } from "../shared/jsx/scene.ts";
import { integral, regionOutline, riemann, riemannSum, type Bar, type Fn1 } from "./math.ts";
import type { PlotDisplay, PlotState } from "./spec.ts";
import { isMath } from "../shared/jsx/words.ts";

type Area = PlotState["areas"][number];

/** Soft enough that the grid and anything drawn over a region still read clearly. */
export const FILL = 0.16;
const BARS = 0.13;
/** Regions sit over the grid and axes but under every curve and line (JSXGraph's polygon layer). */
const LAYER = 3;
const PRIORITY = 2.5;

/** The x span an area covers now: its own from/to, else the view (narrowed to its functions' domains). */
function spanOf(a: Area, state: PlotState): [number, number] {
  const [x0, x1] = state.xRange;
  let lo = x0;
  let hi = x1;
  for (const i of a.between ?? [a.fn!]) {
    const d = state.functions[i]?.domain;
    if (d) [lo, hi] = [Math.max(lo, Math.min(...d)), Math.min(hi, Math.max(...d))];
  }
  return [a.from ?? lo, a.to ?? hi];
}

/** The region's lower and upper edge at x. Infinite edges are held just past the view by the outline. */
function edgesOf(a: Area, fns: Fn1[]): [Fn1, Fn1] {
  if (a.between) return [fns[a.between[0]]!, fns[a.between[1]]!];
  const f = fns[a.fn!]!;
  if (a.side === "above") return [f, () => Infinity];
  if (a.side === "below") return [() => -Infinity, f];
  return [() => 0, f];
}

const barsOf = (a: Area, f: Fn1, [from, to]: [number, number]): Bar[] => riemann(f, from, to, a.rects!, a.rule);

/** What `showValue` writes: the signed area, the rectangles' total, or the size of the gap between two curves. */
export function areaValue(a: Area, state: PlotState, fns: Fn1[]): number | undefined {
  const span = spanOf(a, state);
  if (a.between) {
    const [f, g] = [fns[a.between[0]]!, fns[a.between[1]]!];
    return integral((x) => Math.abs(f(x) - g(x)), Math.min(...span), Math.max(...span));
  }
  if (a.side !== "axis") return undefined;
  if (a.rects !== undefined) return riemannSum(barsOf(a, fns[a.fn!]!, span));
  return integral(fns[a.fn!]!, span[0], span[1]);
}

/** Riemann rectangles as one path: each a closed box, pen lifted between them. */
function barPath(bars: Bar[]): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const b of bars) {
    xs.push(b.x0, b.x0, b.x1, b.x1, b.x0, Number.NaN);
    ys.push(0, b.y, b.y, 0, 0, Number.NaN);
  }
  return { xs, ys };
}

/**
 * Shaded regions: under a curve (signed), between two curves, or one side of a
 * curve; or Riemann rectangles. Each is a single path rebuilt from `now()` on
 * every update, so dragging its ends or changing the count never redraws the board.
 */
export function drawAreas(board: JXG.Board, p: Palette, state: PlotState, display: PlotDisplay, now: () => PlotState, fns: () => Fn1[], labels: Labels): JXG.GeometryElement[] {
  const drawn: JXG.GeometryElement[] = [];
  state.areas.forEach((a0, i) => {
    drawingPart(board, `area${i}`);
    const area = () => now().areas[i] ?? a0;
    const color = toneColor(p, a0.tone);
    /** The span clamped to the view: nothing is sampled where it can't be seen. */
    const shown = (): [number, number] => {
      const [a, b] = spanOf(area(), now());
      const [x0, x1] = state.xRange;
      return [Math.max(x0, Math.min(a, b)), Math.min(x1, Math.max(a, b))];
    };
    const bars = () => barsOf(area(), fns()[a0.fn!]!, spanOf(area(), now()));
    const barWidth = () => {
      const [a, b] = spanOf(area(), now());
      return (Math.abs(b - a) / Math.max(1, Math.round(area().rects ?? 1))) * board.unitX;
    };
    const region = board.create("curve", [[], []], {
      ...quiet,
      fixed: true,
      layer: LAYER,
      fillColor: color,
      fillOpacity: a0.rects !== undefined ? BARS : FILL,
      strokeColor: color,
      strokeWidth: a0.rects !== undefined ? p.stroke1 : 0,
      // Outlines step back as bars narrow, so forty bars read as a fill, not a barcode.
      strokeOpacity: () => (a0.rects === undefined ? 0 : barWidth() >= 14 ? 0.7 : barWidth() >= 6 ? 0.45 : 0.25),
      lineJoin: "round",
    }) as JXG.Curve;
    region.updateDataArray = function () {
      const [a, b] = shown();
      if (!(b > a)) {
        this.dataX = [];
        this.dataY = [];
        return;
      }
      const path = a0.rects !== undefined ? barPath(bars()) : regionOutline(...edgesOf(area(), fns()), a, b, state.yRange);
      this.dataX = path.xs;
      this.dataY = path.ys;
    };
    drawn.push(region);
    if (a0.rects !== undefined) {
      labels.polyline(() => bars().flatMap((r) => [{ x: r.x0, y: 0 }, { x: r.x0, y: r.y }, { x: r.x1, y: r.y }, { x: r.x1, y: 0 }]));
    } else {
      // A fine edge where the AI cut the region off, so its ends read as deliberate.
      for (const end of ["from", "to"] as const) {
        if (a0[end] === undefined) continue;
        const x = () => {
          const v = area()[end] ?? 0;
          const [x0, x1] = state.xRange;
          return v < x0 || v > x1 ? Number.NaN : v;
        };
        const ys = () => edgesOf(area(), fns()).map((e) => e(x())) as [number, number];
        const edge = board.create("segment", [[x, () => ys()[0]], [x, () => ys()[1]]], { ...quiet, fixed: true, layer: LAYER + 1, strokeColor: color, strokeWidth: p.stroke1, strokeOpacity: 0.8 }) as JXG.Line;
        drawn.push(edge);
      }
    }
    if (!display.labels) return;
    const value = a0.showValue && areaValue(a0, state, fns()) !== undefined ? () => areaValue(area(), now(), fns()) ?? 0 : undefined;
    if (!a0.label && !value) return;
    const text = () => {
      const v = value ? short(value()) : "";
      if (!value) return a0.label!;
      if (a0.label) return `${a0.label} = ${v}`;
      return a0.rects !== undefined ? `sum ${v}` : `area ${v}`;
    };
    const look = value ? label("exa-value", color, 12.5) : isMath(a0.label!) ? label("exa-math", color, 17) : label("exa-name", color, 14);
    labels.text(spotsIn(board, area, now, fns, state), text, look, PRIORITY);
  });
  return drawn;
}

/**
 * Spots for an area's label: inside the region, midway between its edges, where
 * it's tallest first; then above it, a step higher each ring, for when it's too
 * thin or crossed by rectangles.
 */
function spotsIn(board: JXG.Board, area: () => Area, now: () => PlotState, fns: () => Fn1[], state: PlotState): Candidate[] {
  const [y0, y1] = state.yRange;
  const hold = (y: number) => (Number.isFinite(y) ? Math.min(y1, Math.max(y0, y)) : y > 0 ? y1 : y0);
  const at = (t: number) => {
    const [a, b] = spanOf(area(), now());
    const [x0, x1] = state.xRange;
    const lo = Math.max(x0, Math.min(a, b));
    const hi = Math.min(x1, Math.max(a, b));
    const x = lo + (hi - lo) * t;
    const [bottom, top] = edgesOf(area(), fns())
      .map((e) => hold(e(x)))
      .sort((m, n) => m - n) as [number, number];
    return { x, bottom, top };
  };
  const inside: Candidate[] = [0.5, 0.35, 0.65, 0.22, 0.78].map((t) => () => [() => at(t).x, () => (at(t).bottom + at(t).top) / 2]);
  const above: Candidate[] = [8, 28, 56].flatMap((gap) => [0.5, 0.3, 0.7, 0.15].map((t): Candidate => (size) => [() => at(t).x, () => at(t).top + (size()[1] / 2 + gap) / board.unitY]));
  return [...inside, ...above];
}
