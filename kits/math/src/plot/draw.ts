import { slope, short } from "@explore/kit-core";
import type JXG from "jsxgraph";
import type { Candidate, Labels } from "../shared/jsx/labels.ts";
import { toneColor, type Palette } from "../shared/jsx/palette.ts";
import { besideLine, compass, toward, type XY } from "../shared/jsx/place.ts";
import { label, quiet } from "../shared/jsx/scene.ts";
import { above, coincide, labelX, type Fn1 } from "./math.ts";
import type { PlotDisplay, PlotState } from "./spec.ts";
import { isMath } from "../shared/jsx/words.ts";
import { drawingPart } from "../shared/jsx/parts.ts";


/** Which labels choose their spot first: the points the learner works with, then what's about them, then names. */
const PRIORITY = { point: 0, slope: 1, curve: 2, guide: 3 };

/** A unit normal pointing up (in pixels, y up) to a curve at x. */
function upFrom(board: JXG.Board, f: Fn1, x: number, h: number): XY {
  const n = { x: -slope(f, x, h) * board.unitY, y: board.unitX };
  const len = Math.hypot(n.x, n.y) || 1;
  return n.y < 0 ? { x: -n.x / len, y: -n.y / len } : { x: n.x / len, y: n.y / len };
}
const flip = (v: XY): XY => ({ x: -v.x, y: -v.y });

/**
 * Curves, with JSXGraph's adaptive plotting handling steep parts and breaks; each
 * named beside itself. A function with a domain is drawn only across it, read
 * from `now()` so its ends can move live; `pieces` are the functions cut to their domains.
 */
export function drawCurves(board: JXG.Board, p: Palette, state: PlotState, display: PlotDisplay, now: () => PlotState, fns: () => Fn1[], pieces: () => Fn1[], labels: Labels): JXG.Curve[] {
  const [x0, x1] = state.xRange;
  const h = (x1 - x0) * 1e-4;
  return state.functions.map((f, i) => {
    drawingPart(board, `fn${i}`);
    const fn = () => fns()[i]!;
    const piece = () => pieces()[i]!;
    const domain = () => now().functions[i]?.domain ?? f.domain ?? [x0, x1];
    const from = () => Math.max(x0, Math.min(...domain()));
    const to = () => Math.min(x1, Math.max(...domain()));
    const color = toneColor(p, f.tone);
    const look = f.dashed ? { strokeWidth: p.stroke2, dash: 2, strokeOpacity: 0.45 } : { strokeWidth: p.stroke };
    const graph = board.create("functiongraph", [(x: number) => fn()(x), from, to], { ...quiet, fixed: true, strokeColor: color, lineCap: "round", ...look }) as JXG.Curve;
    // A faint "before" curve may run behind a name; one with a name of its own may not.
    if (!f.dashed || f.label) labels.curve((x) => piece()(x), x0, x1);
    if (display.labels && f.label) {
      // Spots along the visible end of the curve, just above or below it, square to it; a
      // little further out at each, for when shading or rectangles crowd the curve.
      const spots: Candidate[] = [0.85, 0.95, 0.75, 0.65, 0.5, 0.35, 0.2, 0.08].flatMap((t) => {
        // Placed against where the curve ends up, not where it's drawn while it moves there.
        const at = () => {
          const x = labelX(piece(), state.xRange, state.yRange, t);
          return { x, y: piece()(x) };
        };
        const final = (x: number) => {
          const y = piece()(x);
          return Number.isFinite(y) ? y : fn()(x);
        };
        const up = () => upFrom(board, final, at().x, h);
        return [4, 14].flatMap((gap) => [(size) => besideLine(board, at, up, gap, size), (size) => besideLine(board, at, () => flip(up()), gap, size)] as Candidate[]);
      });
      const math = isMath(f.label);
      const text = labels.text(spots, f.label, label(math ? "exa-math" : "exa-name", color, math ? 17 : 14), PRIORITY.curve);
      // Lying exactly under another named curve (a dashed "before" left where the live one is), it
      // doesn't name itself: its name would float beside a line that's someone else's.
      const over = above(state.functions, i).filter((j) => state.functions[j]!.label);
      if (over.length) labels.showWhen(text, () => !over.some((j) => coincide(piece(), pieces()[j]!, state.xRange, state.yRange, 2 / board.unitY)));
    }
    return graph;
  });
}

/** How far apart two dots' centres must be, in pixels, to show both: two radii (7) and rings (2.5), and a few pixels between. */
export const DOT_ROOM = 24;

/**
 * Which dots, at these pixel spots, step aside: a fixed one that would overlap one listed before
 * it that still shows. Draggable dots always show, so the learner never loses what they hold.
 */
export function crowded(at: XY[], fixed: boolean[], room = DOT_ROOM): boolean[] {
  const hidden: boolean[] = [];
  at.forEach((a, i) => {
    hidden[i] = fixed[i]! && at.slice(0, i).some((b, j) => !hidden[j] && Math.hypot(a.x - b.x, a.y - b.y) < room);
  });
  return hidden;
}

/**
 * Spots around a point: square to its curve if it rides one (on the given side
 * first), else all round it; then the same a ring further out, for when lines
 * and other labels crowd the point.
 */
function around(board: JXG.Board, at: () => XY, first: () => XY, gaps: number[]): Candidate[] {
  return gaps.flatMap((gap) => Array.from({ length: 8 }, (_, k): Candidate => (size) => toward(board, at, () => compass(first())[k]!, gap, size)));
}

/**
 * Points (sliding along their curve when they ride one), their tangents, guide
 * lines and segments. Guides and segments read `now()`, so they follow live values without a redraw.
 */
export function drawPoints(board: JXG.Board, p: Palette, state: PlotState, now: () => PlotState, graphs: JXG.Curve[], fns: () => Fn1[], labels: Labels): { points: Map<string, JXG.Point>; lines: JXG.GeometryElement[] } {
  const lines: JXG.GeometryElement[] = [];
  const points = new Map<string, JXG.Point>();
  const names = new Map<string, JXG.Text>();
  const [x0, x1] = state.xRange;
  const h = (x1 - x0) * 1e-4;
  for (const pt of state.points) {
    drawingPart(board, pt.id);
    const graph = pt.on !== undefined ? graphs[pt.on] : undefined;
    const y = pt.on !== undefined ? fns()[pt.on]!(pt.x) : (pt.y ?? 0);
    const attrs = { ...quiet, name: "", withLabel: false, size: 7, face: "o", fillColor: toneColor(p, pt.tone), strokeColor: p.raised, strokeWidth: 2.5, fixed: !pt.draggable };
    const point = (graph ? board.create("glider", [pt.x, y, graph], attrs) : board.create("point", [pt.x, y], attrs)) as JXG.Point;
    points.set(pt.id, point);
    const at = () => ({ x: point.X(), y: point.Y() });
    labels.dot(at, 9);
    // On a curve the name goes above it and anything about the point (its slope) below; free points look up and left first.
    const up = (): XY => (pt.on !== undefined ? upFrom(board, fns()[pt.on]!, point.X(), h) : { x: -0.7, y: 0.7 });
    const name = pt.label ?? pt.id;
    if (name) names.set(pt.id, labels.text(around(board, at, up, [12, 26]), name, label(isMath(name) ? "exa-point" : "exa-name", p.ink, isMath(name) ? 16 : 14), PRIORITY.point));
  }
  // A fixed dot that would sit on one listed before it fades out (dot and name) until they part,
  // so dots meeting (a market's at its threshold) read as one, not a pile. Only the look changes:
  // its name keeps its spot, so nothing else jumps as it comes and goes.
  const fixed = state.points.map((pt) => !pt.draggable);
  const crowd = () => {
    const all = state.points.map((pt) => points.get(pt.id)!);
    const hidden = crowded(all.map((pt) => ({ x: pt.coords.scrCoords[1]!, y: pt.coords.scrCoords[2]! })), fixed);
    state.points.forEach((pt, i) => {
      for (const node of [all[i]!.rendNode, names.get(pt.id)?.rendNode] as (HTMLElement | SVGElement | undefined)[]) {
        if (!node) continue;
        node.style.transition = "opacity 120ms";
        node.style.opacity = hidden[i] ? "0" : "";
        node.style.pointerEvents = hidden[i] ? "none" : "";
      }
    });
  };
  if (state.points.length > 1) board.on("update", crowd);
  for (const [k, t] of state.tangents.entries()) {
    drawingPart(board, `tangent${k}`);
    const point = points.get(t.at);
    const on = state.points.find((q) => q.id === t.at)?.on;
    if (!point || on === undefined) continue;
    const tangent = board.create("tangent", [point], { ...quiet, fixed: true, strokeColor: p.accent, strokeWidth: p.stroke2, lineCap: "round" }) as JXG.Line;
    lines.push(tangent);
    const m = () => slope(fns()[on]!, point.X(), h);
    labels.segment(() => [
      { x: x0, y: point.Y() + m() * (x0 - point.X()) },
      { x: x1, y: point.Y() + m() * (x1 - point.X()) },
    ]);
    const at = () => ({ x: point.X(), y: point.Y() });
    const down = () => flip(upFrom(board, fns()[on]!, point.X(), h));
    labels.text(around(board, at, down, [14, 30]), () => `slope ${short(m())}`, label("exa-value", p.muted, 12.5), PRIORITY.slope);
  }
  state.guides.forEach((g, i) => {
    drawingPart(board, `guide${i}`);
    const vertical = g.x !== undefined;
    const at = () => {
      const now_ = now().guides[i];
      return (vertical ? now_?.x : now_?.y) ?? 0;
    };
    const [y0, y1] = state.yRange;
    const ends = (): [XY, XY] => (vertical ? [{ x: at(), y: y0 }, { x: at(), y: y1 }] : [{ x: x0, y: at() }, { x: x1, y: at() }]);
    const guide = board.create("segment", [[() => ends()[0].x, () => ends()[0].y], [() => ends()[1].x, () => ends()[1].y]], { ...quiet, fixed: true, dash: 2, strokeColor: p.muted, strokeWidth: 1.5 }) as JXG.Line;
    lines.push(guide);
    labels.segment(ends);
    if (g.label) {
      // Beside the guide (never on it), at its far end or a little along it, on either side;
      // failing those (a guide running through the axis numbers, say), a little further out, on
      // the numbers' far side first (below, or left) so the axis doesn't come between label and guide.
      const spots: Candidate[] = [];
      for (const gap of [6, 20]) {
        for (const along of [0, 0.3, 1]) {
          for (const side of gap > 6 ? [-1, 1] : [1, -1]) {
            spots.push((size) => {
              const w = () => size()[0] / 2 + gap;
              const ht = () => size()[1] / 2 + gap;
              const toward = along < 1 ? 1 : -1;
              if (vertical) return [() => at() + (side * w()) / board.unitX, () => y1 + (y0 - y1) * along - (toward * ht()) / board.unitY];
              return [() => x1 + (x0 - x1) * along - (toward * w()) / board.unitX, () => at() + (side * ht()) / board.unitY];
            });
          }
        }
      }
      labels.text(spots, g.label, label("exa-note", p.muted, 11.5), PRIORITY.guide);
    }
  });
  state.segments.forEach((sg, i) => {
    drawingPart(board, `segment${i}`);
    const xy = (k: "from" | "to"): XY => now().segments[i]?.[k] ?? sg[k];
    const end = (k: "from" | "to") => [() => xy(k).x, () => xy(k).y];
    const color = toneColor(p, sg.tone);
    const look =
      sg.style === "band" ? { strokeWidth: 8, strokeOpacity: 0.35 } : sg.style === "dashed" ? { strokeWidth: p.stroke2, dash: 2 } : { strokeWidth: p.stroke2 };
    const line = board.create("segment", [end("from"), end("to")], { ...quiet, fixed: true, strokeColor: color, lineCap: "round", ...look }) as JXG.Line;
    lines.push(line);
    labels.segment(() => [xy("from"), xy("to")]);
  });
  return { points, lines };
}
