import { clippedLength, distanceTo, overlapArea, rectAt, type Rect } from "./collide.ts";

/**
 * Where labels go, so they stay clear of lines, points and each other: a
 * renderer-free placer in pixels for any kit. Each label offers candidate spots
 * (centres), best first; every spot is scored against what's drawn and the
 * cheapest kept. Feed the result to a `Glide` so a label that moves glides.
 *
 *   const spots = placeLabels(labels, { segments, dots, rects, bounds }, { previous });
 */

export interface XY {
  x: number;
  y: number;
}

export interface LabelBox {
  id: string;
  /** Measured size in px. */
  w: number;
  h: number;
  /** Candidate centres in px, preferred first. */
  spots: XY[];
  /** Lower places first, so the most important label gets the best spot. Default 1. */
  priority?: number;
  /** May be hidden when no spot is clear of everything. */
  optional?: boolean;
}

export interface Obstacles {
  /** Lines to keep off (edges, arrows, a sampled curve), as px segments. */
  segments?: [XY, XY][];
  /** Points a label must never cover, with a radius in px. */
  dots?: (XY & { r: number })[];
  /** Areas to keep clear: shapes' boxes, other text. */
  rects?: Rect[];
  /** The frame: a label is kept inside it. */
  bounds?: Rect;
  /**
   * Things that come and go (a spark's flash, a glow that fades in): a label steers clear
   * of them when it picks a spot, but never moves or hides because one appears under it,
   * or it would hop every time the effect fires. Its halo keeps it readable meanwhile.
   */
  passing?: Pick<Obstacles, "segments" | "dots" | "rects">;
}

export interface Placement {
  id: string;
  /** Index of the chosen spot. */
  spot: number;
  /** Centre in px, moved inside `bounds` if needed. */
  x: number;
  y: number;
  hidden: boolean;
}

export interface PlaceOptions {
  /**
   * Spot choices from the last placement: a label keeps its spot while it still fits
   * there (a line may graze it), and when it must move it takes a clear spot near
   * where it was, only if that's clearly better and a cleaner kind of spot (off a label
   * or point, or clear of lines: see `kind`). The same keep-spot rule as the maths
   * kit's labels (kits/math/src/shared/jsx/choose.ts). Pass it while things move and
   * when the layout shifts or resizes, so labels don't jump; leave it out when a step
   * changes, so each label finds its best spot again (and glides there).
   */
  previous?: ReadonlyMap<string, number>;
  /** Breathing room around a label, in px. */
  clear?: number;
}

/** Any line through a label costs this much plus LINE_PX per px of it: crossings are avoided first, then kept short. */
const CROSSED = 80;
const LINE_PX = 2;
const ON_POINT = 400;
const ON_LABEL = 400;
/** A nudge towards earlier spots when others are about as good. */
const PREFERENCE = 6;
/** A label keeps its spot while lines only graze it: up to this many px of line through its padded box. */
const GRAZE_PX = 8;
const KEEP = CROSSED + GRAZE_PX * LINE_PX;
/** Moving costs this much per px travelled, so the nearest good spot wins. */
const MOVE_PX = 0.6;
/** A move must win by at least this much, so a label doesn't flick back and forth on a borderline. */
const SWITCH = 24;

export function placeLabels(labels: LabelBox[], obstacles: Obstacles = {}, options: PlaceOptions = {}): Map<string, Placement> {
  const clear = options.clear ?? 3;
  const { segments = [], dots = [], rects = [], bounds, passing = {} } = obstacles;
  const placed: Rect[] = [];
  const out = new Map<string, Placement>();
  /** What a padded box at a spot runs into: lines through it (px), and covered points and areas. */
  const against = (box: Rect, tight: Rect, o: Pick<Obstacles, "segments" | "dots" | "rects">, labels: Rect[]) => {
    const crossing = (o.segments ?? []).reduce((sum, [a, b]) => sum + clippedLength(a.x, a.y, b.x, b.y, box), 0);
    let covers = 0;
    for (const d of o.dots ?? []) if (distanceTo(d.x, d.y, tight) < d.r) covers += ON_POINT;
    for (const r of [...labels, ...(o.rects ?? [])]) {
      const area = overlapArea(r, box);
      if (area > 0) covers += ON_LABEL + area / 10;
    }
    return (crossing > 0 ? CROSSED + crossing * LINE_PX : 0) + covers;
  };
  for (const label of [...labels].sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1))) {
    if (!label.spots.length) continue;
    const centre = (i: number) => inside(label.spots[i]!, label.w, label.h, bounds);
    /** Per spot: what stays put costs (lines through it, of that), and what passes by costs. */
    const fixed: number[] = [];
    const lines: number[] = [];
    const passes: number[] = [];
    label.spots.forEach((_, i) => {
      const c = centre(i);
      const box = rectAt(c.x, c.y, label.w, label.h, clear);
      const tight = rectAt(c.x, c.y, label.w, label.h);
      lines[i] = against(box, tight, { segments }, []);
      fixed[i] = lines[i]! + against(box, tight, { dots, rects }, placed);
      passes[i] = against(box, tight, passing, []);
    });
    const spotKind = (i: number) => kind(fixed[i]!, lines[i]);
    const cheapest = (score: (i: number) => number, among = fixed.map((_, i) => i)) => among.reduce((m, i) => (score(i) < score(m) ? i : m));
    /** Keeps the spot it had while it still fits (whatever passes by); otherwise the nearest clearly better one. */
    const keepOrMove = (at: number): number => {
      const here = fixed[at]!;
      if (here <= KEEP) return at;
      const from = centre(at);
      const score = (i: number) => {
        const p = centre(i);
        return fixed[i]! + passes[i]! + MOVE_PX * Math.hypot(p.x - from.x, p.y - from.y) + i * 0.01;
      };
      const was = spotKind(at);
      let move = at;
      for (let i = 0; i < fixed.length; i++) if (spotKind(i) < was && (move === at || score(i) < score(move))) move = i;
      return move !== at && score(move) + SWITCH < here ? move : at;
    };
    const before = options.previous?.get(label.id);
    const kept = before !== undefined && before < fixed.length ? keepOrMove(before) : undefined;
    // A fresh pick: the cheapest spot, steered off what passes by only among spots of the same kind,
    // so it never takes a worse spot it would leave next frame.
    const plain = cheapest((i) => fixed[i]! + i * PREFERENCE);
    const best = kept ?? cheapest((i) => fixed[i]! + passes[i]! + i * PREFERENCE, fixed.map((_, i) => i).filter((i) => spotKind(i) === spotKind(plain)));
    // Only what stays put hides a label: something passing by never does.
    const hidden = Boolean(label.optional) && (best === before ? fixed[best]! > KEEP : fixed[best]! >= CROSSED);
    const c = centre(best);
    out.set(label.id, { id: label.id, spot: best, x: c.x, y: c.y, hidden });
    if (!hidden) placed.push(rectAt(c.x, c.y, label.w, label.h));
  }
  return out;
}

/**
 * What kind of spot it is: 0 fits (at most a graze), 1 only lines cross it, 2 it covers a
 * label or point. A label that must move goes only to a cleaner kind: where nothing fits,
 * swapping one crossed spot for another would have it hopping at every value.
 */
const kind = (trouble: number, lines = 0): 0 | 1 | 2 => (trouble <= KEEP ? 0 : trouble - lines > 0 ? 2 : 1);

/** Moves a centre just enough that the whole label stays within `bounds`. */
function inside(p: XY, w: number, h: number, bounds?: Rect): XY {
  if (!bounds) return p;
  const fit = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  return { x: fit(p.x, bounds.l + w / 2, bounds.r - w / 2), y: fit(p.y, bounds.t + h / 2, bounds.b - h / 2) };
}

/** Eight spots around a box (a shape's bounds), `gap` px out, starting above and going round. */
export function around(box: Rect, w: number, h: number, gap = 6): XY[] {
  const cx = (box.l + box.r) / 2;
  const cy = (box.t + box.b) / 2;
  const up = box.t - gap - h / 2;
  const down = box.b + gap + h / 2;
  const left = box.l - gap - w / 2;
  const right = box.r + gap + w / 2;
  return [
    { x: cx, y: up },
    { x: right, y: cy },
    { x: cx, y: down },
    { x: left, y: cy },
    { x: right, y: up },
    { x: right, y: down },
    { x: left, y: down },
    { x: left, y: up },
  ];
}
