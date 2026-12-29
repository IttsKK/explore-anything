import { offset, resample, smooth, type Pt } from "./geometry.ts";
import { edgeId, hasReverse, on } from "./graph.ts";
import { layered, type RawLayout } from "./layered.ts";
import { ring } from "./ring.ts";
import { extentOf } from "./extent.ts";
import { clipEnds, FONT, nodeBox, type Measure, type NodeBox, type Placed } from "./shapes.ts";
import { selfLoop } from "./loops.ts";
import type { ChartDisplay, ChartEdge, ChartNode } from "./spec.ts";

/** Points per edge: every edge glides point for point when the layout changes. */
export const EDGE_POINTS = 28;
const MARGIN = 14;
/** Spare room stretches the spacing, up to this much. */
const STRETCH = 2.6;
/** The other direction must fit this much better before the chart turns. */
const HYSTERESIS = 1.15;

export type Direction = "right" | "down";

export interface Scene {
  dir: Direction | "ring";
  compact: boolean;
  /** Scale of the boxes and their words (1 = natural size). */
  s: number;
  boxes: Record<string, NodeBox>;
  /** Screen centre and scaled size of each node. */
  nodes: Record<string, Placed>;
  /** Each edge on screen, clipped to its nodes, EDGE_POINTS long. */
  edges: Record<string, Pt[]>;
  /** Words shown on each edge (its label, its cost), where it has any. */
  words: Record<string, string>;
}

export interface SceneInput {
  nodes: ChartNode[];
  edges: ChartEdge[];
  display: ChartDisplay;
  layout: "flow" | "ring";
  direction: "auto" | Direction;
  /** How many nodes are drawn, in list order. */
  shown: number;
  w: number;
  h: number;
  measure: Measure;
  /** The direction it was drawn in last, kept unless the other fits clearly better. */
  was?: Direction | undefined;
  /** Room above nodes for flags. */
  top?: number;
}

/** The words on an edge: its label (hidden when compact, unless lit) and its cost. */
function edgeWords(e: ChartEdge, display: ChartDisplay, compact: boolean): string | undefined {
  const label = display.labels && e.label && (!compact || on(e.lit, false)) ? e.label : undefined;
  const cost = display.costs ? String(Math.round(e.cost * 10) / 10) : undefined;
  return label && cost ? `${label} · ${cost}` : (label ?? cost);
}

interface Trial {
  raw: RawLayout;
  boxes: Record<string, NodeBox>;
  /** Words on each edge, measured. */
  words: Record<string, { w: number; h: number }>;
  compact: boolean;
  fit: number;
}

function attempt(input: SceneInput, dir: Direction | "ring", compact: boolean, room: { w: number; h: number }): Trial {
  const boxes = Object.fromEntries(input.nodes.map((n) => [n.id, nodeBox(n, input.measure, compact, input.display.labels)]));
  const sized = input.nodes.map((n) => ({ id: n.id, w: boxes[n.id]!.w, h: boxes[n.id]!.h }));
  const words: Record<string, { w: number; h: number }> = {};
  const labels: Record<string, { w: number; h: number }> = {};
  for (const e of input.edges) {
    const text = edgeWords(e, input.display, compact);
    if (!text) continue;
    words[edgeId(e)] = { w: input.measure(text, FONT.edge, 550) + 8, h: 18 };
    // Short words (a cost) sit beside the line; longer ones get room of their own in the layout.
    if (text.length > 3) labels[edgeId(e)] = words[edgeId(e)]!;
  }
  const raw = dir === "ring" ? ring(sized, input.edges, room, words) : layered(sized, input.edges, labels, dir, compact);
  const b = extentOf(sized.map((n) => n.id), { at: raw.nodes, size: boxes, paths: raw.edges, edges: input.edges, words, loops: raw.centre ?? (dir === "ring" ? "right" : dir) });
  const fit = Math.min(room.w / Math.max(1, b.x1 - b.x0), room.h / Math.max(1, b.y1 - b.y0));
  return { raw, boxes, words, compact, fit };
}

/** Full size if it fits, else compact; the better of the two directions when it's 'auto'. */
function choose(input: SceneInput, room: { w: number; h: number }): Trial & { dir: Direction | "ring" } {
  const dirs: (Direction | "ring")[] = input.layout === "ring" ? ["ring"] : input.direction === "auto" ? ["right", "down"] : [input.direction];
  const best = (dir: Direction | "ring") => {
    const full = attempt(input, dir, false, room);
    return full.fit >= 1 ? full : attempt(input, dir, true, room);
  };
  const trials = dirs.map((dir) => ({ ...best(dir), dir }));
  if (trials.length === 1) return trials[0]!;
  const score = (t: Trial) => Math.min(1, t.fit) * (t.compact ? 0.9 : 1);
  const [right, down] = trials as [Trial & { dir: Direction }, Trial & { dir: Direction }];
  // Drawn before: keep its direction unless the other fits clearly better. New: the better fit, right on a tie.
  if (input.was === undefined) return score(down) > score(right) * 1.02 ? down : right;
  const kept = input.was === "down" ? down : right;
  const other = kept === right ? down : right;
  return score(other) > score(kept) * HYSTERESIS ? other : kept;
}

/**
 * Lays the chart out for a panel: positions every node (the whole declared graph),
 * then points the camera at the shown ones: full size with spacing stretched to
 * use spare room, or scaled down to fit. Edges are clipped to their outlines.
 */
export function layoutScene(input: SceneInput): Scene {
  const top = input.top ?? 0;
  const room = { w: Math.max(40, input.w - 2 * MARGIN), h: Math.max(40, input.h - 2 * MARGIN - top) };
  const trial = choose(input, room);
  const { raw, boxes } = trial;
  const count = Math.max(1, Math.min(input.nodes.length, Math.floor(input.shown)));
  const visible = input.nodes.slice(0, count);

  // The camera frames the shown nodes and everything they draw: arcs, words, loops.
  const box = extentOf(visible.map((n) => n.id), { at: raw.nodes, size: boxes, paths: raw.edges, edges: input.edges, words: trial.words, loops: raw.centre ?? (trial.dir === "ring" ? "right" : trial.dir) });
  const spanX = Math.max(...visible.map((n) => raw.nodes[n.id]!.x)) - Math.min(...visible.map((n) => raw.nodes[n.id]!.x));
  const spanY = Math.max(...visible.map((n) => raw.nodes[n.id]!.y)) - Math.min(...visible.map((n) => raw.nodes[n.id]!.y));
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  const s = Math.min(1, room.w / Math.max(1, bw), room.h / Math.max(1, bh));
  // Spare room on either axis spreads the boxes out along it (their size stays).
  const stretch = (span: number, size: number, avail: number) => (span < 1 ? 1 : Math.max(1, Math.min(STRETCH, (avail / s - (size - span)) / span)));
  const kx = trial.dir === "ring" ? 1 : stretch(spanX, bw, room.w);
  const ky = trial.dir === "ring" ? 1 : stretch(spanY, bh, room.h);
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const place = (p: Pt): Pt => ({ x: input.w / 2 + s * kx * (p.x - cx), y: top / 2 + input.h / 2 + s * ky * (p.y - cy) });

  const nodes: Record<string, Placed> = {};
  for (const n of input.nodes) {
    const b = boxes[n.id]!;
    nodes[n.id] = { shape: n.shape, ...place(raw.nodes[n.id]!), w: b.w * s, h: b.h * s };
  }
  const edges: Record<string, Pt[]> = {};
  const words: Record<string, string> = {};
  const xs = Object.values(raw.nodes).map((p) => p.x);
  const ys = Object.values(raw.nodes).map((p) => p.y);
  const centre = place(raw.centre ?? { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
  for (const e of input.edges) {
    const id = edgeId(e);
    const text = edgeWords(e, input.display, trial.compact);
    if (text) words[id] = text;
    const a = nodes[e.from]!;
    const b = nodes[e.to]!;
    const head = e.style === "arrow" || e.style === "both" ? 3 : 1;
    if (e.from === e.to) {
      edges[id] = resample(clipEnds(selfLoop(a, trial.dir, centre, s), a, a, 1, head), EDGE_POINTS);
      continue;
    }
    const path = raw.edges[id];
    if (!path) continue;
    // A two-way pair runs side by side, each on the right of the way it goes.
    const curve = smooth(path.map(place), 8);
    const lane = hasReverse(input.edges, e) ? offset(curve, 4.5 * Math.max(0.85, s)) : curve;
    edges[id] = resample(clipEnds(lane, a, b, e.style === "both" ? 3 : 1, head), EDGE_POINTS);
  }
  return { dir: trial.dir, compact: trial.compact, s, boxes, nodes, edges, words };
}
