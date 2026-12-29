import { short } from "@explore/kit-core";
import type JXG from "jsxgraph";
import type { Labels } from "./labels.ts";
import type { Palette } from "./palette.ts";
import { toward } from "./place.ts";
import { AXIS_MARGIN, label as labelStyle, quiet } from "./scene.ts";

export interface FrameOptions {
  grid: boolean;
  axes: boolean;
  axisNumbers: boolean;
}

type Range = [number, number];

/**
 * Axes and grid in the theme's colours. Grid lines are the axes' own ticks drawn
 * full-length, so they always line up with the numbers and share their spacing.
 * Returns the grid and axis lines, for a scene that keeps them within its ranges.
 */
export function createFrame(board: JXG.Board, p: Palette, o: FrameOptions, ranges: { x: Range; y: Range }, labels?: Labels, titles: AxisTitles = {}, categories: AxisCategories = {}): { grid: JXG.GeometryElement[]; axes: JXG.GeometryElement[] } {
  const label = { cssClass: "exa-tick", highlightCssClass: "exa-tick", strokeColor: p.muted, fontSize: 11, display: "html", parse: false, transitionDuration: 0 };
  // Each axis crosses the other at 0 when 0 is in view, else runs along the low edge of the view,
  // so its numbers sit in the margin left for them, never off the plot or over the x axis's name.
  const at = { x: axisAt(ranges.x), y: axisAt(ranges.y) };
  const ticks = {
    strokeColor: o.grid ? p.grid : "transparent",
    strokeOpacity: 1,
    strokeWidth: 1,
    majorHeight: -1,
    minorTicks: 0,
    insertTicks: false,
    drawZero: false,
    // Grid lines under both axes: one may fall where the other axis runs along an edge of the view.
    layer: 1,
    drawLabels: o.axisNumbers,
  };
  const axis = { ...quiet, strokeColor: o.axes ? p.axis : "transparent", strokeWidth: p.stroke1, firstArrow: false, lastArrow: false, fixed: true };
  // Numbers only within the ranges the AI chose; the margin around them stays quiet.
  const numbers = (axis: 1 | 2, [lo, hi]: Range) => (tick: JXG.Coords, _zero: JXG.Coords, value?: number) => {
    const v = value ?? tick.usrCoords[axis]!;
    const slack = (hi - lo) * 1e-6;
    return v >= lo - slack && v <= hi + slack ? short(v) : "";
  };
  // The 0 tick is left out where the axes cross at the origin (both 0s would share the corner), not where they cross elsewhere.
  const x = board.create("axis", [[0, at.y], [1, at.y]], { ...axis, ticks: { ...ticks, drawZero: at.y !== 0, generateLabelText: numbers(1, ranges.x), label: { ...label, offset: [0, -8], anchorX: "middle", anchorY: "top" } } }) as JXG.Axis;
  const y = board.create("axis", [[at.x, 0], [at.x, 1]], { ...axis, ticks: { ...ticks, drawZero: at.x !== 0, generateLabelText: numbers(2, ranges.y), label: { ...label, offset: [-8, 0], anchorX: "right", anchorY: "middle" } } }) as JXG.Axis;
  // Our own spacing: a round step (1, 2 or 5 × 10ⁿ) at least TICK_GAP pixels apart, on each axis separately.
  const space = () => {
    x.defaultTicks.setAttribute({ ticksDistance: niceStep(TICK_GAP / board.unitX) });
    y.defaultTicks.setAttribute({ ticksDistance: niceStep(TICK_GAP / board.unitY) });
  };
  space();
  board.on("boundingbox", space);
  // A categorical axis trades its numbers and grid for named bands: dividers between, names centred under each.
  const grids: JXG.GeometryElement[] = [x.defaultTicks, y.defaultTicks] as unknown as JXG.GeometryElement[];
  const named: JXG.Ticks[] = [];
  const categorize = (axis: JXG.Axis, names: string[] | undefined, [lo, hi]: Range, place: object, i: 0 | 1) => {
    if (!names?.length) return;
    axis.defaultTicks.setAttribute({ visible: false });
    const { dividers, centres } = bands(names.length, [lo, hi]);
    grids[i] = board.create("ticks", [axis, dividers], { ...ticks, drawLabels: false }) as unknown as JXG.GeometryElement;
    // Dividers are part of the picture: labels keep off them, so none straddles two bands.
    const across = i === 0 ? ranges.y : ranges.x;
    for (const d of dividers) labels?.segment(() => (i === 0 ? [{ x: d, y: across[0] }, { x: d, y: across[1] }] : [{ x: across[0], y: d }, { x: across[1], y: d }]));
    named.push(board.create("ticks", [axis, centres], {
      ...ticks,
      strokeColor: "transparent",
      drawLabels: true,
      labels: names,
      generateLabelText: (_t: JXG.Coords, _z: JXG.Coords, v?: unknown) => String(v ?? ""),
      label: { ...label, cssClass: "exa-category", highlightCssClass: "exa-category", strokeColor: p.ink, ...place },
    }) as JXG.Ticks);
  };
  categorize(x, categories.x, ranges.x, { offset: [0, -8], anchorX: "middle", anchorY: "top" }, 0);
  categorize(y, categories.y, ranges.y, { offset: [-8, 0], anchorX: "right", anchorY: "middle" }, 1);
  if (labels) keepNumbersClear(labels, [...(o.axisNumbers ? [x.defaultTicks, y.defaultTicks] : []), ...named]);
  if (o.axes && labels) nameAxes(board, p, ranges, labels, titles);
  // Labels keep off the axes too, wherever they cross the ranges.
  if (o.axes && labels) {
    labels.segment(() => [{ x: ranges.x[0], y: at.y }, { x: ranges.x[1], y: at.y }]);
    labels.segment(() => [{ x: at.x, y: ranges.y[0] }, { x: at.x, y: ranges.y[1] }]);
  }
  return { grid: grids, axes: [x, y] };
}

/** Where an axis crosses the other: at 0 when 0 is in the range, else at its low end. */
export function axisAt([lo, hi]: Range): number {
  return lo <= 0 && 0 <= hi ? 0 : lo;
}

/** Names for equal bands along an axis, low end first, shown in place of its numbers. */
export interface AxisCategories {
  x?: string[];
  y?: string[];
}

/** n equal bands across a range, low end first: the lines between them and the middle of each. */
export function bands(n: number, [lo, hi]: Range): { dividers: number[]; centres: number[] } {
  const w = (hi - lo) / n;
  return { dividers: Array.from({ length: n - 1 }, (_, k) => lo + (k + 1) * w), centres: Array.from({ length: n }, (_, k) => lo + (k + 0.5) * w) };
}

/** Room left of the plot for y category names, as numbersRoom is for numbers. */
export function categoriesRoom(names: string[], base: number): number {
  return Math.max(base, Math.ceil(Math.max(...names.map((n) => n.length)) * CATEGORY_CHAR_W + 12));
}
/** About how wide one character of a category name is, in pixels (12px text). */
const CATEGORY_CHAR_W = 7;

export interface AxisTitles {
  x?: string;
  y?: string;
}

/**
 * What each axis measures, outside the plot so nothing moving inside it can run
 * over them: the y axis's name above its top (the scene leaves room there, see
 * TITLE_ROOM) over the y axis, the x axis's below the numbers at the bottom, flush with the right
 * end of the x range (see X_TITLE_ROOM).
 */
function nameAxes(board: JXG.Board, p: Palette, ranges: { x: Range; y: Range }, labels: Labels, titles: AxisTitles): void {
  const style = labelStyle("exa-axis", p.muted, 12);
  const PRIORITY = 4;
  if (titles.x) {
    // Sitting on the bottom of the margin (4px in, as every label keeps from the edge), under the axis numbers.
    const below = (h: number) => AXIS_MARGIN.bottom + X_TITLE_ROOM - 4 - h / 2;
    const flush = (size: () => [number, number]): [() => number, () => number] => [() => ranges.x[1] - size()[0] / 2 / board.unitX, () => ranges.y[0] - below(size()[1]) / board.unitY];
    labels.text([flush], titles.x, style, PRIORITY);
  }
  if (titles.y) {
    const top = () => ({ x: axisAt(ranges.x), y: ranges.y[1] });
    labels.text([(size) => toward(board, top, () => ({ x: 0, y: 1 }), 7, size)], titles.y, style, PRIORITY);
  }
}

/**
 * Room left of the plot for the y axis's numbers: the widest one (an end of the
 * range, or a step between, which may carry decimals the ends don't), so 1000
 * shows whole instead of clipped to "000".
 */
export function numbersRoom([lo, hi]: Range, base: number): number {
  const step = niceStep(((hi - lo) * TICK_GAP) / 400);
  const widest = Math.max(...[lo, hi, lo + step, hi - step].map((v) => short(Math.round(v / step) * step).length));
  return Math.max(base, Math.ceil(widest * CHAR_W + 12));
}
/** About how wide one character of an axis number is, in pixels (11px text). */
const CHAR_W = 6.6;

/** Extra room above the plot for the y axis's name. */
export const TITLE_ROOM = 20;
/** Extra room below the plot (under the axis numbers) for the x axis's name. */
export const X_TITLE_ROOM = 20;

/** The least room between grid lines (and so between axis numbers), in pixels. */
const TICK_GAP = 44;

/** The smallest round step (1, 2 or 5 × 10ⁿ) that's at least `min`. */
export function niceStep(min: number): number {
  if (!(min > 0) || !Number.isFinite(min)) return 1;
  const power = 10 ** Math.floor(Math.log10(min));
  for (const m of [1, 2, 5, 10]) if (m * power >= min - 1e-12) return m * power;
  return 10 * power;
}

/** No other label goes where an axis number is drawn. */
function keepNumbersClear(labels: Labels, ticks: JXG.Ticks[]): void {
  labels.avoid(() => ticks.flatMap((t) => (t as unknown as { labels: (JXG.Text | null)[] }).labels ?? []));
}
