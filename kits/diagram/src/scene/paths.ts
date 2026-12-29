import { REACH } from "./glyphs.ts";
import type { Point } from "./layout.ts";
import type { DrawLink, SceneModel } from "./model.ts";

export interface LinkShape {
  d: string;
  /** The arrowhead, when the link points. */
  head?: string;
}

const ARROW = 8;

/**
 * The path of one link from item `a` to item `b`. Both ends stop at the items'
 * edges (`trim` from each centre: [from a, from b]). With `bow`, the link arcs that far out
 * (a vector: which way and how far) so it passes round the items between.
 */
export function linkShape(a: Point, b: Point, trim: [number, number], bow: Point | undefined, arrow: boolean): LinkShape {
  // Items on top of each other (one gliding past another) have no gap to draw in. Trimming
  // anyway would turn the line inside out and spin it as the two pass: shrink it to a point.
  if (!bow && Math.hypot(b.x - a.x, b.y - a.y) <= trim[0] + trim[1] + (arrow ? ARROW + 2 : 0)) {
    const m = { x: ((a.x + b.x) / 2).toFixed(1), y: ((a.y + b.y) / 2).toFixed(1) };
    return { d: `M${m.x} ${m.y}L${m.x} ${m.y}` };
  }
  const control = bow ? { x: (a.x + b.x) / 2 + bow.x * 2, y: (a.y + b.y) / 2 + bow.y * 2 } : undefined;
  const start = toward(a, control ?? b, trim[0]);
  const endDir = unit(sub(b, control ?? a));
  const back = trim[1] + (arrow ? 2 : 0);
  const end = { x: b.x - endDir.x * back, y: b.y - endDir.y * back };
  // The line stops short of an arrowhead's tip so it never shows through the point.
  const stem = arrow ? { x: end.x - endDir.x * ARROW * 0.7, y: end.y - endDir.y * ARROW * 0.7 } : end;
  const f = (n: number) => n.toFixed(1);
  const d = control ? `M${f(start.x)} ${f(start.y)}Q${f(control.x)} ${f(control.y)} ${f(stem.x)} ${f(stem.y)}` : `M${f(start.x)} ${f(start.y)}L${f(stem.x)} ${f(stem.y)}`;
  if (!arrow) return { d };
  const n = { x: -endDir.y, y: endDir.x };
  const base = { x: end.x - endDir.x * ARROW, y: end.y - endDir.y * ARROW };
  const w = ARROW * 0.55;
  return { d, head: `M${f(end.x)} ${f(end.y)}L${f(base.x + n.x * w)} ${f(base.y + n.y * w)}L${f(base.x - n.x * w)} ${f(base.y - n.y * w)}Z` };
}

/**
 * A link along a row (or down a column) that would cut through the items in
 * between bows round them instead, higher the further it spans, so links
 * nest like an arc diagram. `side` is the way to bow; `room` caps how far
 * (with too little room, it runs straight and the items cover it).
 */
export function bowFor(a: Point, b: Point, others: Point[], size: number, side: Point, room: number): Point | undefined {
  const isEnd = (p: Point) => Math.hypot(p.x - a.x, p.y - a.y) < 1 || Math.hypot(p.x - b.x, p.y - b.y) < 1;
  const blocked = others.some((p) => !isEnd(p) && nearSegment(p, a, b) < size * 0.55);
  if (!blocked || room < size * 0.5) return undefined;
  const height = Math.min(Math.hypot(b.x - a.x, b.y - a.y) * 0.28 + size * 0.2, room);
  return { x: side.x * height, y: side.y * height };
}

/** Distance from `p` to the segment a–b. */
export function nearSegment(p: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const len2 = ab.x * ab.x + ab.y * ab.y;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len2)) : 0;
  return Math.hypot(p.x - (a.x + ab.x * t), p.y - (a.y + ab.y * t));
}

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
function unit(v: Point): Point {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
}
const toward = (from: Point, to: Point, by: number): Point => {
  const u = unit(sub(to, from));
  return { x: from.x + u.x * by, y: from.y + u.y * by };
};

/** A link ready to draw: its shape, from where things stand this frame. */
export interface PlacedLink extends LinkShape {
  key: string;
  link: DrawLink;
  /** Where its tag goes, if it has one. */
  tagAt: Point;
}

/**
 * Shapes every link from the positions as they are now (`at` reads them, so
 * links follow items while they glide). `ends` reads a link's two ends (a round's games glide
 * theirs on their own). The newest link comes last, on top.
 */
export function placeLinks(
  m: SceneModel,
  at: (key: string) => Point,
  size: number,
  room: (group: string) => number,
  ends: (link: DrawLink) => [Point, Point] = (link) => [at(link.a), at(link.b)],
): PlacedLink[] {
  const reach = new Map(m.items.map((it) => [it.key, REACH[it.shape] * size]));
  const members = new Map<string, Point[]>();
  for (const it of m.items) members.set(it.group, [...(members.get(it.group) ?? []), at(it.key)]);
  const out = m.links.map((link) => {
    const [a, b] = ends(link);
    const inLine = link.along === "row" ? Math.abs(a.y - b.y) < 1 : link.along === "column" ? Math.abs(a.x - b.x) < 1 : false;
    const side = link.along === "column" ? { x: 1, y: 0 } : { x: 0, y: -1 };
    const bow = inLine ? bowFor(a, b, members.get(link.group) ?? [], size, side, room(link.group)) : undefined;
    const trim: [number, number] = [reach.get(link.a) ?? 0, reach.get(link.b) ?? 0];
    // The tag sits on the curve itself: a quadratic's control point is twice the bow out from the middle.
    const t = link.tagAt;
    const c = { x: (a.x + b.x) / 2 + (bow?.x ?? 0) * 2, y: (a.y + b.y) / 2 + (bow?.y ?? 0) * 2 };
    const tagAt = { x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y };
    return { key: link.key, link, tagAt, ...linkShape(a, b, trim, bow, link.style === "arrow") };
  });
  // Faded links sit at the back, an isolated item's links over them, the newest on top.
  const rank = (l: DrawLink) => (l.newest ? 3 : l.lit ? 2 : l.faded ? 0 : 1);
  return out.map((l, i) => ({ l, i })).sort((x, y) => rank(x.l.link) - rank(y.l.link) || x.i - y.i).map(({ l }) => l);
}
