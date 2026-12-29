import { fmt } from "@explore/kit-core";
import { drawingPart } from "../shared/jsx/parts.ts";
import type JXG from "jsxgraph";
import type { Palette } from "../shared/jsx/palette.ts";
import type { Candidate, Labels } from "../shared/jsx/labels.ts";
import { besideLine, compass, toward, type XY } from "../shared/jsx/place.ts";
import { label, quiet } from "../shared/jsx/scene.ts";
import { angleDeg, distance, polygonArea } from "./geometry.ts";
import type { GeometryDisplay, GeometryState } from "./spec.ts";
import { isMath } from "../shared/jsx/words.ts";

type Points = Map<string, JXG.Point>;
const xy = (p: JXG.Point) => ({ x: p.X(), y: p.Y() });

/** The middle of all points: labels move away from it, outside the shape. */
const centreOf = (points: Points) => () => {
  const all = [...points.values()];
  return { x: all.reduce((s, p) => s + p.X(), 0) / all.length, y: all.reduce((s, p) => s + p.Y(), 0) / all.length };
};

/** Which labels choose their spot first: points' names, then measurements. */
const PRIORITY = { point: 0, angle: 1, length: 2, area: 3 };

/** Eight spots around `at`, starting in direction `first` (pixels, y up) and turning both ways. */
function around(board: JXG.Board, at: () => XY, first: () => XY, gap: number): Candidate[] {
  return Array.from({ length: 8 }, (_, k): Candidate => (size) => toward(board, at, () => compass(first())[k]!, gap, size));
}

const px = (board: JXG.Board, v: XY): XY => ({ x: v.x * board.unitX, y: v.y * board.unitY });

/** Points: accent when the learner can drag them (snapping to the display's step), ink when fixed. Named outside the shape. */
export function drawPoints(board: JXG.Board, p: Palette, state: GeometryState, display: GeometryDisplay, labels: Labels): Points {
  const points: Points = new Map();
  for (const pt of state.points) {
    drawingPart(board, pt.id);
    const snap = display.snap > 0;
    points.set(
      pt.id,
      board.create("point", [pt.x, pt.y], {
        ...quiet,
        name: "",
        withLabel: false,
        size: 7,
        face: "o",
        fillColor: pt.draggable ? p.accent : p.ink,
        strokeColor: p.raised,
        strokeWidth: 2.5,
        fixed: !pt.draggable,
        snapToGrid: snap,
        snapSizeX: display.snap,
        snapSizeY: display.snap,
      }) as JXG.Point,
    );
  }
  const centre = centreOf(points);
  for (const point of points.values()) labels.dot(() => xy(point), 9);
  if (display.labels) {
    for (const pt of state.points) {
      drawingPart(board, pt.id);
      const point = points.get(pt.id)!;
      const out = () => {
        const c = centre();
        return px(board, { x: point.X() - c.x, y: point.Y() - c.y });
      };
      const name = pt.label ?? pt.id;
      labels.text(around(board, () => xy(point), out, 12), name, label(isMath(name) ? "exa-point" : "exa-name", p.ink, isMath(name) ? 16 : 14), PRIORITY.point);
    }
  }
  drawingPart(board, undefined);
  return points;
}

/** Polygons, segments and circles. Returns their strokes, to draw in. */
export function drawShapes(board: JXG.Board, p: Palette, state: GeometryState, points: Points, labels: Labels): SVGElement[] {
  const strokes: SVGElement[] = [];
  const line = { ...quiet, fixed: true, strokeColor: p.ink, strokeWidth: p.stroke, lineCap: "round" };
  for (const g of state.polygons) {
    drawingPart(board, g.id);
    const verts = g.points.map((id) => points.get(id)!);
    const poly = board.create("polygon", verts, {
      ...quiet,
      fixed: true,
      fillColor: p.accent,
      fillOpacity: g.shade ? 0.12 : 0,
      vertices: { visible: false },
      borders: line,
    }) as JXG.Polygon;
    (poly as unknown as { borders: JXG.Line[] }).borders.forEach((b) => {
      strokes.push(b.rendNode as unknown as SVGElement);
      (b.rendNode as unknown as Element).setAttribute("data-part", g.id);
    });
    verts.forEach((v, i) => {
      const w = verts[(i + 1) % verts.length]!;
      labels.segment(() => [xy(v), xy(w)]);
    });
    if (g.showArea) {
      const cx = () => verts.reduce((s, v) => s + v.X(), 0) / verts.length;
      const cy = () => verts.reduce((s, v) => s + v.Y(), 0) / verts.length;
      const spots: Candidate[] = [[0, 0], [0, -18], [0, 18], [-28, 0], [28, 0]].map(([dx, dy]) => () => [() => cx() + dx! / board.unitX, () => cy() + dy! / board.unitY]);
      labels.text(spots, () => `area ${fmt(polygonArea(verts.map(xy)))}`, label("exa-value", p.muted, 12.5), PRIORITY.area, true);
    }
  }
  drawingPart(board, undefined);
  for (const s of state.segments) {
    const a = points.get(s.from)!;
    const b = points.get(s.to)!;
    const seg = board.create("segment", [a, b], line) as JXG.Line;
    strokes.push(seg.rendNode as unknown as SVGElement);
    labels.segment(() => [xy(a), xy(b)]);
    if (s.showLength) {
      // Beside the side, outside the shape first; at its middle, or a little towards either end.
      const centre = centreOf(points);
      const spots: Candidate[] = [0.5, 0.35, 0.65].flatMap((t) => {
        const at = () => ({ x: a.X() + (b.X() - a.X()) * t, y: a.Y() + (b.Y() - a.Y()) * t });
        const out = () => {
          const d = px(board, { x: b.X() - a.X(), y: b.Y() - a.Y() });
          const n = { x: -d.y, y: d.x };
          const len = Math.hypot(n.x, n.y) || 1;
          const c = centre();
          const toCentre = px(board, { x: c.x - at().x, y: c.y - at().y });
          const sign = n.x * toCentre.x + n.y * toCentre.y > 0 ? -1 : 1;
          return { x: (sign * n.x) / len, y: (sign * n.y) / len };
        };
        return [(size) => besideLine(board, at, out, 5, size), (size) => besideLine(board, at, () => ({ x: -out().x, y: -out().y }), 5, size)] as Candidate[];
      });
      labels.text(spots, () => fmt(distance(xy(a), xy(b))), label("exa-value", p.muted, 12.5), PRIORITY.length);
    }
  }
  for (const c of state.circles) {
    const center = points.get(c.center)!;
    const through = c.through ? points.get(c.through)! : undefined;
    const circle = board.create("circle", through ? [center, through] : [center, c.radius!], { ...line, fillOpacity: 0 }) as JXG.Circle;
    strokes.push(circle.rendNode as unknown as SVGElement);
    labels.polyline(() => {
      const r = circle.Radius();
      return Array.from({ length: 73 }, (_, k) => ({ x: center.X() + r * Math.cos((k * Math.PI) / 36), y: center.Y() + r * Math.sin((k * Math.PI) / 36) }));
    });
  }
  return strokes;
}

/** Angle marks (a square for right angles), with their size in degrees inside the angle, or just outside it when it's too narrow. */
export function drawAngles(board: JXG.Board, p: Palette, state: GeometryState, points: Points, labels: Labels): void {
  for (const a of state.angles) {
    const [from, at, to] = [points.get(a.from)!, points.get(a.at)!, points.get(a.to)!];
    const degrees = () => angleDeg(xy(at), xy(from), xy(to));
    board.create("nonreflexangle", [from, at, to], {
      ...quiet,
      fixed: true,
      radius: () => 26 / board.unitX,
      orthoType: "square",
      orthoSensitivity: 0.5,
      fillColor: p.accent,
      fillOpacity: 0.16,
      strokeColor: p.accent,
      strokeWidth: p.stroke2,
      name: "",
      withLabel: false,
    });
    // The arc itself, so nothing else is written across it.
    labels.polyline(() => {
      const r = 26 / board.unitX;
      const start = Math.atan2(from.Y() - at.Y(), from.X() - at.X());
      let sweep = Math.atan2(to.Y() - at.Y(), to.X() - at.X()) - start;
      while (sweep > Math.PI) sweep -= 2 * Math.PI;
      while (sweep < -Math.PI) sweep += 2 * Math.PI;
      return Array.from({ length: 13 }, (_, k) => ({ x: at.X() + r * Math.cos(start + (sweep * k) / 12), y: at.Y() + r * Math.sin(start + (sweep * k) / 12) }));
    });
    if (a.showValue) {
      const bisector = () => {
        const u = px(board, { x: from.X() - at.X(), y: from.Y() - at.Y() });
        const v = px(board, { x: to.X() - at.X(), y: to.Y() - at.Y() });
        const lu = Math.hypot(u.x, u.y) || 1;
        const lv = Math.hypot(v.x, v.y) || 1;
        return { x: u.x / lu + v.x / lv, y: u.y / lu + v.y / lv };
      };
      const outside = () => ({ x: -bisector().x, y: -bisector().y });
      const spots: Candidate[] = [
        ...[30, 44].map((gap): Candidate => (size) => toward(board, () => xy(at), bisector, gap, size)),
        // Outside the corner when the inside is too tight: straight out, then turning either way.
        ...[14, 26].flatMap((gap) => [0, 1, 2, 3, 4].map((k): Candidate => (size) => toward(board, () => xy(at), () => compass(outside())[k]!, gap, size))),
      ];
      labels.text(spots, () => `${fmt(degrees(), 0)}°`, label("exa-value", p.accent, 12.5), PRIORITY.angle);
    }
  }
}
