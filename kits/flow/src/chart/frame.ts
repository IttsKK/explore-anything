import { uncrowd, type Crowded } from "./crowd.ts";
import { at, wordWidth, type WordSpot } from "./edgewords.ts";
import { length, type Pt } from "./geometry.ts";
import { edgeId, on } from "./graph.ts";
import { leadAt, type ChartModel } from "./model.ts";
import { FONT, type Measure, type Placed } from "./shapes.ts";
import type { ChartState } from "./spec.ts";
import { stackTags, tagSpot } from "./tags.ts";
import { instances, nodeGlow, positions, trail, type Instance, type Marker, type TrailPiece } from "./tokens.ts";
import { placeWords, type Rect, type WordBox } from "./words.ts";
import type { Chip, EdgeWord, Flag } from "./Words.svelte";

interface FrameInput {
  s: ChartState;
  model: ChartModel;
  geo: { nodes: Record<string, Placed>; edges: Record<string, Pt[]>; s: number };
  lost: Record<string, number>;
  shownIds: Set<string>;
  measure: Measure;
  w: number;
  h: number;
  /** Edge labels and sub-labels are on. */
  words: boolean;
  compact: boolean;
  costs: boolean;
  canDrag: (token: string) => boolean;
  /** Where each edge's words sit along it (from placeEdgeWords). */
  wordSpots: Record<string, WordSpot>;
}

export interface Frame {
  markers: Crowded[];
  trails: TrailPiece[];
  glow: Record<string, { glow: number; tone: Marker["tone"] }>;
  /** Token words before they're placed beside their token. */
  chips: Chip[];
  flags: Flag[];
  edgeWords: EdgeWord[];
  /** Where each chip sits beside its token (offsets), given where they were. */
  offsets: (was: Record<string, Pt>) => Record<string, Pt>;
  /** Lost tokens that can show again (sent anew, or wound back). */
  stale: string[];
}

const CHIP_H = 20;
const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });

/** Everything that moves this frame: tokens, their words and trails, the glow they leave, edge words. */
export function frameTokens(f: FrameInput): Frame {
  const { s, model, geo, shownIds } = f;
  const shown = (id: string | undefined) => id !== undefined && shownIds.has(id);
  const markers: Marker[] = [];
  const trails: TrailPiece[] = [];
  const chips: Chip[] = [];
  const tagSpots: { key: string; at: Pt; text: string; tone: Flag["tone"] }[] = [];
  const glowing: { route: (typeof model.routes)[string]; tone: Marker["tone"]; stream: boolean; spots: Instance[] }[] = [];
  const stale: string[] = [];

  for (const t of s.tokens) {
    const r = model.routes[t.id]!;
    const lead = leadAt(t.at, r, t.repeat);
    const hopShown = (k: number) => shown(r.nodes[Math.max(0, Math.min(k, r.nodes.length - 1))]) && shown(r.nodes[Math.min(k + 1, r.nodes.length - 1)]);
    if (t.shape === "tag") {
      const at = tagSpot(r, geo, lead);
      if (at && t.at >= 0 && hopShown(Math.floor(lead))) tagSpots.push({ key: t.id, at, text: t.labels?.[0] ?? t.label ?? t.id, tone: t.tone });
      continue;
    }
    const sent = new Map(positions(t, r).map((o) => [`${t.id}:${o.n}`, o.p]));
    for (const [key, d] of Object.entries(f.lost)) if (key.startsWith(`${t.id}:`) && (!sent.has(key) || sent.get(key)! <= d)) stale.push(key);
    const spots = instances(t, r, geo, f.lost).filter((i) => hopShown(Math.min(Math.floor(i.p), r.hops.length - 1)));
    glowing.push({ route: r, tone: t.tone, stream: t.repeat || t.count > 1, spots });
    for (const [i, inst] of spots.entries()) {
      const first = i === 0;
      const drag = f.canDrag(t.id) && t.count === 1;
      markers.push({ ...inst, shape: t.shape, tone: t.tone, lead: first && !t.repeat, drag });
      // A stream's words ride on its first token only, so they stay readable.
      if (first && inst.words) chips.push({ key: t.id, x: inst.x, y: inst.y, w: f.measure(inst.words, FONT.word, 600) + 16, text: inst.words, tone: inst.stuck ? "warn" : t.tone, opacity: inst.opacity * inst.clear, r: drag && !t.repeat ? 13 : 9 });
    }
    if (t.at >= 0) trails.push(...trail(t, r, geo, lead).filter((p) => hopShown(p.hop)));
  }

  const lifts = stackTags(tagSpots.map((t) => t.at));
  const flags: Flag[] = tagSpots.map((t, i) => ({ key: t.key, x: t.at.x, y: t.at.y - lifts[i]!, w: f.measure(t.text, FONT.word, 650) + 16, text: t.text, tone: t.tone }));

  const edgeWords: EdgeWord[] = [];
  const texts = edgeTexts(s, shownIds, f.words, f.compact, f.costs);
  s.edges.forEach((e) => {
    const id = edgeId(e);
    const pts = geo.edges[id];
    const text = texts[id];
    if (!pts || !text) return;
    const spot = f.wordSpots[id] ?? { f: 0.5, by: 10 };
    const p = at(pts, length(pts), spot);
    // Kept inside the frame, as the placer assumed.
    const hw = wordWidth(text, f.measure) / 2;
    const x = Math.min(f.w - hw - 2, Math.max(hw + 2, p.x));
    const y = Math.min(f.h - 10, Math.max(10, p.y));
    edgeWords.push({ key: id, x, y, text, lit: on(e.lit, false), cut: !on(e.up, true) });
  });

  const offsets = (was: Record<string, Pt>) => {
    const avoid: Rect[] = [
      ...Object.entries(geo.nodes)
        .filter(([id]) => shown(id))
        .map(([, n]) => grow({ x: n.x - n.w / 2, y: n.y - n.h / 2, w: n.w, h: n.h }, 3)),
      ...edgeWords.map((e) => ({ x: e.x - (f.measure(e.text, FONT.edge, 550) + 6) / 2, y: e.y - 9, w: f.measure(e.text, FONT.edge, 550) + 6, h: 18 })),
      ...flags.map((g) => ({ x: g.x - g.w / 2, y: g.y - 26, w: g.w, h: 26 })),
    ];
    const boxes: WordBox[] = chips.map((c) => ({ key: c.key, x: c.x, y: c.y, w: c.w, h: CHIP_H, r: c.r }));
    return placeWords(boxes, avoid, { w: f.w, h: f.h }, was);
  };

  return { markers: uncrowd(markers), trails, glow: nodeGlow(glowing), chips, flags, edgeWords, offsets, stale };
}

/** The words on each shown edge: its label (hidden when compact, unless lit) and its cost. */
export function edgeTexts(s: ChartState, shownIds: Set<string>, words: boolean, compact: boolean, costs: boolean): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of s.edges) {
    if (!shownIds.has(e.from) || !shownIds.has(e.to)) continue;
    const label = words && e.label && (!compact || on(e.lit, false)) ? e.label : undefined;
    const cost = costs ? String(Math.round(e.cost * 10) / 10) : undefined;
    const text = label && cost ? `${label} · ${cost}` : (label ?? cost);
    if (text) out[edgeId(e)] = text;
  }
  return out;
}
