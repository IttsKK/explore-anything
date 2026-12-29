import { placeLabels, type LabelBox, type Obstacles, type XY } from "@explore/kit-core";
import { length, pointAt, type Pt } from "./geometry.ts";
import { edgeId, hasReverse, type EdgeLike } from "./graph.ts";
import { FONT, type Measure, type Placed } from "./shapes.ts";

/** Where an edge's words sit, relative to the edge: so they ride along as it glides. */
export interface WordSpot {
  /** How far along the edge, 0–1. */
  f: number;
  /** Signed distance off the line, along its normal (-sin, cos). */
  by: number;
}

export interface WordsInput {
  edges: EdgeLike[];
  /** Each edge's points on screen, where it has any. */
  paths: Record<string, Pt[]>;
  /** Words shown on each edge, by edge id. */
  words: Record<string, string>;
  nodes: Placed[];
  /** Edges (by id) with a click handle at their middle. */
  handles: Set<string>;
  /** Click handles on node corners. */
  nodeHandles: Pt[];
  measure: Measure;
  w: number;
  h: number;
}

/** Room a ring handle (and its hover) needs, plus breathing room. */
const RING = 10.5;
const H = 16;
/** Half a packet's height, plus a little: tokens pass the words without touching them. */
const PACKET = 4;
/** Along-the-edge spots, best first. */
const ALONG = [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8];

export const wordWidth = (text: string, measure: Measure): number => measure(text, FONT.edge, 550) + 6;

/**
 * Picks a clear spot for every edge's words (labels and costs): beside the line,
 * off other lines, nodes, click handles, the frame and each other, using the shared
 * placer. Spots near the middle and on the usual side (above, or right) come first.
 */
export function placeEdgeWords(input: WordsInput, previous?: ReadonlyMap<string, number>): { spots: Record<string, WordSpot>; picks: Map<string, number> } {
  const labels: LabelBox[] = [];
  const options: Record<string, WordSpot[]> = {};
  for (const e of input.edges) {
    const id = edgeId(e);
    const pts = input.paths[id];
    const text = input.words[id];
    if (!pts || pts.length < 2 || !text) continue;
    const w = wordWidth(text, input.measure);
    const total = length(pts);
    const list: WordSpot[] = [];
    const add = (f: number, by: number) => list.push({ f, by });
    if (e.from === e.to) add(0.5, 12);
    else {
      const mid = pointAt(pts, total / 2);
      const nx = -Math.sin(mid.angle);
      const ny = Math.cos(mid.angle);
      // A two-way pair keeps each word on its own side; others prefer above, or right.
      const twin = hasReverse(input.edges, e);
      const pref = twin ? 1 : ny > 0.3 || (Math.abs(ny) <= 0.3 && nx < 0) ? -1 : 1;
      // Off the line by half the words' extent across it, clear of passing packets, and of a ring at the middle.
      const ring = input.handles.has(id) ? RING - 2 : PACKET;
      const clear = (f: number) => {
        const p = pointAt(pts, f * total);
        return Math.abs(Math.sin(p.angle)) * (w / 2) + Math.abs(Math.cos(p.angle)) * (H / 2) + 3 + ring;
      };
      for (const f of ALONG) {
        const by = clear(f) + (twin ? 4 : 0);
        add(f, pref * by);
        if (!twin) add(f, -pref * by);
      }
      // Further out at the middle, when the line beside it is busy.
      add(0.5, pref * (clear(0.5) + 10));
      if (!twin) add(0.5, -pref * (clear(0.5) + 10));
    }
    options[id] = list;
    labels.push({ id, w, h: H, spots: list.map((o) => at(pts, total, o)) });
  }

  const segments: [XY, XY][] = [];
  for (const pts of Object.values(input.paths)) for (let i = 1; i < pts.length; i++) segments.push([pts[i - 1]!, pts[i]!]);
  const dots: Obstacles["dots"] = [
    ...[...input.handles].flatMap((id) => {
      const pts = input.paths[id];
      return pts ? [{ ...pointAt(pts, length(pts) / 2), r: RING }] : [];
    }),
    ...input.nodeHandles.map((p) => ({ ...p, r: RING })),
  ];
  const rects = input.nodes.map((n) => ({ l: n.x - n.w / 2 - 2, t: n.y - n.h / 2 - 2, r: n.x + n.w / 2 + 2, b: n.y + n.h / 2 + 2 }));
  const placed = placeLabels(labels, { segments, dots, rects, bounds: { l: 2, t: 2, r: input.w - 2, b: input.h - 2 } }, { previous, clear: 2 });

  const spots: Record<string, WordSpot> = {};
  const picks = new Map<string, number>();
  for (const [id, p] of placed) {
    spots[id] = options[id]![p.spot]!;
    picks.set(id, p.spot);
  }
  return { spots, picks };
}

/** Where a word spot is on an edge's points. */
export function at(pts: Pt[], total: number, o: WordSpot): Pt {
  const p = pointAt(pts, o.f * total);
  return { x: p.x - Math.sin(p.angle) * o.by, y: p.y + Math.cos(p.angle) * o.by };
}
