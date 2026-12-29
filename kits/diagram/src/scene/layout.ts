/**
 * Where everything in a scene goes, worked out from the panel's size alone:
 * groups share the space in equal slots, every item is drawn at one size (so
 * groups compare), and labels get room of their own so they never sit on items.
 * Pure, so it's tested without a browser.
 */

import { pileFit, pileItems, rowStarts, stepRows, type Point } from "./arrangements.ts";

export type { Point };

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Arrangement = "row" | "column" | "grid" | "steps" | "circle" | "pile";
/** Where an item's name goes: on the item, under it, beside it (in a column), or outside the ring. */
export type NamePlace = "none" | "inside" | "below" | "side" | "outside";

export interface GroupInput {
  id: string;
  count: number;
  layout: Arrangement;
  columns?: number | undefined;
  names: NamePlace;
  /** Each row of a grid or staircase is named at its left (A's row, B's row). */
  rowNames?: boolean;
  labelled: boolean;
  /** Has links within it that arc round items in between (a row or column linked beyond neighbours). */
  arcs: boolean;
  /** Names and label go above the items instead: set by the layout when links leave from below. */
  flip?: boolean;
  /** Names beside a column go on its right: set by the layout when links arrive from the left. */
  namesRight?: boolean;
  notesAbove: number;
  notesBelow: number;
}

export interface PlacedGroup {
  id: string;
  items: Point[];
  /** Where each item's name sits. */
  names: Point[];
  /** False when neighbouring names would touch (a crowded ring at a small size): they're left out rather than overlap. */
  namesFit: boolean;
  /** Where each row's name sits, top row first (rowNames). */
  rows: Point[];
  /** A slight turn per item, in degrees, so a pile looks dropped rather than stacked. */
  turns: number[];
  /** The items and their names. */
  bounds: Rect;
  /** Where the group's label is centred, just under its items. */
  label: Point;
  /** Centres of the group's notes, in order. */
  above: Point[];
  below: Point[];
  /** How far links may arc out from a line of items (above a row, right of a column) to pass round others. */
  arcRoom: number;
  slot: Rect;
}

export interface SceneLayout {
  /** Every item's size (its glyph's box), in pixels. */
  size: number;
  groups: PlacedGroup[];
  /** Centres of the scene's own notes, at its top and bottom. */
  top: Point[];
  bottom: Point[];
}

export const MAX_SIZE = 46;
export const MIN_SIZE = 12;
const PAD = 14;
const SLOT_GAP = 22;
/** Between stacked groups. */
const STACK_GAP = 34;
/** Centre-to-centre spacing in rows and grids, in item sizes. */
const PITCH = 1.5;
/** Neighbours on a ring sit a little further apart, so the links between them read. */
const RING_PITCH = 1.7;
/** Below this, a long row wraps rather than shrinking further. */
const COMFY = 26;
const NAME = 16;
/** A ring item's name: how far from the item's edge, and its rough size (a letter or two). */
const NAME_GAP = 7;
const NAME_H = 13;
const NAME_W = 12;
/** How far an item's glyph reaches from its centre, in item sizes (about the widest; see glyphs.ts REACH). */
const REACH = 0.44;
const LABEL = 24;
const NOTE = 20;
/** Clear space between the outermost arc and anything beyond it. */
const ARC_GAP = 10;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Lays out the scene in a `w` × `h` panel. `notesTop`/`notesBottom` count the
 * scene-wide notes; `linked` lists groups joined by links ([from, to] indexes).
 */
export function layoutScene(groups: GroupInput[], w: number, h: number, notesTop = 0, notesBottom = 0, linked: [number, number][] = []): SceneLayout {
  const inner: Rect = { x: PAD, y: PAD + notesTop * NOTE, w: Math.max(1, w - 2 * PAD), h: Math.max(1, h - 2 * PAD - (notesTop + notesBottom) * NOTE) };
  const across = slots(inner, groups.length, "across");
  const down = slots(inner, groups.length, "down");
  const sizeAcross = commonSize(groups, across);
  const sizeDown = commonSize(groups, down);
  const stacked = groups.length > 1 && stack(groups, linked, sizeAcross, sizeDown);
  const chosen = stacked ? down : across;
  const size = stacked ? sizeDown : sizeAcross;
  // Groups joined by links keep names and labels on their outer sides, clear of the links between.
  const joined = linked.filter(([a, b]) => a !== b);
  const sides = groups.map((g, i) => {
    if (stacked && joined.some(([a, b]) => Math.min(a, b) === i)) return { ...g, flip: true };
    if (!stacked && joined.some(([a, b]) => Math.max(a, b) === i)) return { ...g, namesRight: true };
    return g;
  });
  const measured = sides.map((g, i) => measure(g, chosen[i]!, size));
  // Side by side, groups stand on one baseline, like things set out on a table, so their labels line up.
  const band = Math.max(0, ...measured.map((m) => m.blockH));
  const bandTop = inner.y + Math.max(0, (inner.h - band) / 2);
  // Stacked, groups sit together, the whole stack centred; linked ones keep their slots' spread so the links between read.
  const stackH = measured.reduce((sum, m) => sum + m.blockH, 0) + STACK_GAP * (groups.length - 1);
  let next = inner.y + Math.max(0, (inner.h - stackH) / 2);
  const tops = measured.map((m, i) => {
    if (!stacked) return bandTop + band - m.blockH;
    if (joined.length) return chosen[i]!.y + Math.max(0, (chosen[i]!.h - m.blockH) / 2);
    const top = next;
    next += m.blockH + STACK_GAP;
    return top;
  });
  const placed = sides.map((g, i) => place(g, chosen[i]!, measured[i]!, tops[i]!));
  // The scene's own notes sit just above and below what's drawn, not out at the panel's edges.
  const first = Math.min(...tops);
  const last = Math.max(...tops.map((t, i) => t + measured[i]!.blockH));
  return {
    size,
    groups: placed,
    top: notes(notesTop, w / 2, Math.max(PAD + NOTE / 2 + (notesTop - 1) * NOTE, first - NOTE / 2 - 6), -1).reverse(),
    bottom: notes(notesBottom, w / 2, Math.min(h - PAD - NOTE / 2 - (notesBottom - 1) * NOTE, last + NOTE / 2 + 6), 1),
  };
}

/**
 * Side by side reads as "these sets, compared", so groups stack only when that's
 * clearly roomier (a tall, narrow panel), or when links run between rows: rows
 * linked to rows face each other stacked, and columns side by side.
 */
function stack(groups: GroupInput[], linked: [number, number][], across: number, down: number): boolean {
  const facing = linked.filter(([a, b]) => a !== b).flatMap(([a, b]) => [groups[a]?.layout, groups[b]?.layout]);
  if (facing.length && facing.every((l) => l === "row")) return true;
  if (facing.length && facing.every((l) => l === "column")) return false;
  return down > across * 1.1;
}

/** Equal slots for `n` groups, left to right or top to bottom. */
function slots(r: Rect, n: number, dir: "across" | "down"): Rect[] {
  const count = Math.max(1, n);
  const span = ((dir === "across" ? r.w : r.h) - SLOT_GAP * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) =>
    dir === "across" ? { x: r.x + i * (span + SLOT_GAP), y: r.y, w: span, h: r.h } : { x: r.x, y: r.y + i * (span + SLOT_GAP), w: r.w, h: span },
  );
}

/** The room a group's items get in its slot, once its label and notes have theirs. */
function itemRoom(g: GroupInput, slot: Rect): { w: number; h: number } {
  return { w: slot.w, h: Math.max(1, slot.h - (g.labelled ? LABEL : 0) - (g.notesAbove + g.notesBelow) * NOTE) };
}

/** One size for every item in the scene: the largest that lets every group fit its slot. */
function commonSize(groups: GroupInput[], slotsFor: Rect[]): number {
  const fits = groups.map((g, i) => fitSize(g, itemRoom(g, slotsFor[i]!)));
  return clamp(Math.min(MAX_SIZE, ...fits), MIN_SIZE, MAX_SIZE);
}

const below = (g: GroupInput) => (g.names === "below" ? NAME : 0);

/** Size of a block of `cols` × `rows` items fitting w × h. */
const blockSize = (cols: number, rows: number, w: number, h: number, under: number) =>
  Math.min(w / ((cols - 1) * PITCH + 1), (h - rows * under) / ((rows - 1) * PITCH + 1));

/** The largest item size at which a group fits `room`. */
export function fitSize(g: GroupInput, space: { w: number; h: number }): number {
  const n = g.count;
  const room = g.names === "side" || g.rowNames ? { w: space.w - NAME * 2, h: space.h } : space;
  if (n <= 0) return Infinity;
  const under = below(g);
  switch (g.layout) {
    case "row":
    case "column": {
      // The fewest lines that keep items a comfortable size; failing that, whatever is largest.
      let best = 0;
      for (let lines = 1; lines <= n; lines++) {
        const per = Math.ceil(n / lines);
        const size = g.layout === "row" ? blockSize(per, lines, room.w, room.h, under) : blockSize(lines, per, room.w, room.h, under);
        if (size >= Math.min(COMFY, MAX_SIZE)) return size;
        best = Math.max(best, size);
      }
      return best;
    }
    case "grid": {
      const cols = gridColumns(g);
      return blockSize(cols, Math.ceil(n / cols), room.w, room.h, under);
    }
    case "steps": {
      const { cols, cells } = stepRows(n);
      return blockSize(cols, cells[cells.length - 1]![1] + 1, room.w, room.h, under);
    }
    case "circle": {
      const outside = g.names === "outside" ? NAME * 1.3 : 0;
      const m = Math.min(room.w, room.h) / 2 - outside;
      if (n === 1) return m * 2;
      // Items as big as the gap to their neighbours allows, on the largest ring that fits.
      const k = (2 * Math.sin(Math.PI / n)) / RING_PITCH;
      return (k * m) / (1 + k / 2);
    }
    case "pile":
      return pileFit(n, room);
  }
}

export const gridColumns = (g: Pick<GroupInput, "count" | "columns">) => g.columns ?? Math.max(1, Math.ceil(Math.sqrt(g.count)));


/** Item positions centred on (0, 0), with their names and turns. */
function arrange(g: GroupInput, s: number, room: { w: number; h: number }): { items: Point[]; names: Point[]; turns: number[]; rows: Point[] } {
  const n = g.count;
  const under = below(g);
  const items: Point[] = [];
  const turns = new Array<number>(n).fill(0);
  const block = (cols: number, rows: number, at: (i: number) => [number, number]) => {
    const px = s * PITCH;
    const py = s * PITCH + under;
    for (let i = 0; i < n; i++) {
      const [c, r] = at(i);
      items.push({ x: (c - (cols - 1) / 2) * px, y: (r - (rows - 1) / 2) * py - under / 2 });
    }
  };
  if (g.layout === "row") {
    const cols = Math.max(1, Math.min(n, Math.floor((room.w - s) / (s * PITCH) + 1e-9) + 1));
    block(cols, Math.ceil(n / cols), (i) => [i % cols, Math.floor(i / cols)]);
  } else if (g.layout === "column") {
    const rows = Math.max(1, Math.min(n, Math.floor((room.h - s - under) / (s * PITCH + under) + 1e-9) + 1));
    block(Math.ceil(n / rows), rows, (i) => [Math.floor(i / rows), i % rows]);
  } else if (g.layout === "grid") {
    const cols = gridColumns(g);
    block(Math.min(cols, n), Math.ceil(n / cols), (i) => [i % cols, Math.floor(i / cols)]);
  } else if (g.layout === "steps") {
    const { cols, cells } = stepRows(n);
    block(cols, cells[n - 1]![1] + 1, (i) => cells[i]!);
  } else if (g.layout === "circle") {
    const outside = g.names === "outside" ? NAME * 1.3 : 0;
    const fill = Math.min(room.w, room.h) / 2 - s / 2 - outside;
    // A few items don't need a vast ring: it stays in proportion to them.
    const r = n === 1 ? 0 : Math.max(0, Math.min(fill, s * (1.6 + n * 0.45)));
    for (let i = 0; i < n; i++) items.push(polar(r, ringAngle(i, n)));
    // Names sit outside the ring, squarely on one side of their item (above, below, left or
    // right, whichever faces most outward) and the same distance from its edge, so they read as
    // set beside it rather than floating off at an angle.
    const names = items.map((p, i) => {
      if (n === 1) return { x: p.x, y: p.y - (s * REACH + NAME_GAP + NAME_H / 2) };
      const a = ringAngle(i, n);
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      return Math.abs(uy) >= 0.6
        ? { x: p.x, y: p.y + Math.sign(uy) * (s * REACH + NAME_GAP + NAME_H / 2) }
        : { x: p.x + Math.sign(ux) * (s * REACH + NAME_GAP + NAME_W / 2), y: p.y };
    });
    return { items, names, turns, rows: [] };
  } else {
    const pile = pileItems(n, s, room);
    items.push(...pile.items);
    turns.splice(0, n, ...pile.turns);
  }
  const shift = (s / 2 + NAME / 2 + 1) * (g.flip ? -1 : 1);
  const aside = (s / 2 + NAME * 0.75) * (g.namesRight ? 1 : -1);
  const names = items.map((p) => (g.names === "below" ? { x: p.x, y: p.y + shift } : g.names === "side" ? { x: p.x + aside, y: p.y } : p));
  return { items, names, turns, rows: g.rowNames ? rowStarts(items, s / 2 + NAME * 0.75) : [] };
}

/** Evenly round the ring, clockwise from the top. */
export const ringAngle = (i: number, n: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;
const polar = (r: number, a: number): Point => ({ x: r * Math.cos(a), y: r * Math.sin(a) });


/** A group arranged about (0, 0), with its extent and the height of its whole block (notes, items, label). */
function measure(g: GroupInput, slot: Rect, s: number) {
  const { items, names, turns, rows } = arrange(g, s, itemRoom(g, slot));
  const pts = [...items.map((p) => ({ ...p, r: s / 2 })), ...(g.names === "none" || g.names === "inside" ? [] : names.map((p) => ({ ...p, r: NAME / 2 }))), ...rows.map((p) => ({ ...p, r: NAME / 2 }))];
  const edge = (f: (p: (typeof pts)[number]) => number, pick: (...n: number[]) => number) => (pts.length ? pick(...pts.map(f)) : 0);
  const box = { left: edge((p) => p.x - p.r, Math.min), right: edge((p) => p.x + p.r, Math.max), top: edge((p) => p.y - p.r, Math.min), bottom: edge((p) => p.y + p.r, Math.max) };
  const arc = arcHeight(g, items, s, itemRoom(g, slot));
  // Arcs are part of the group: notes sit beyond them and the whole thing is centred.
  if (arc && g.layout === "row") box.top = Math.min(box.top, items[0]!.y - arc - ARC_GAP);
  if (arc && g.layout === "column") box.right = Math.max(box.right, items[0]!.x + arc + ARC_GAP);
  const blockH = g.notesAbove * NOTE + (box.bottom - box.top) + (g.labelled ? LABEL : 0) + g.notesBelow * NOTE;
  return { items, names, turns, rows, box, blockH, arc };
}

/**
 * How far links may arc out from a single row (above it) or column (to its
 * right): enough for the longest to clear the items it passes, within the room.
 */
function arcHeight(g: GroupInput, items: Point[], s: number, room: { w: number; h: number }): number {
  if (!g.arcs || items.length < 3 || (g.layout !== "row" && g.layout !== "column")) return 0;
  const along = g.layout === "row" ? items.map((p) => p.x) : items.map((p) => p.y);
  const across = new Set((g.layout === "row" ? items.map((p) => p.y) : items.map((p) => p.x)).map(Math.round));
  // A wrapped line would arc over its own items; there links run straight.
  if (across.size > 1) return 0;
  const span = Math.max(...along) - Math.min(...along);
  const free = (g.layout === "row" ? room.h - below(g) : room.w) - s / 2 - 4;
  return Math.max(0, Math.min(span * 0.28 + s * 0.2, free));
}

/** Puts a measured group in its slot, its block starting at `blockTop`. */
function place(g: GroupInput, slot: Rect, m: ReturnType<typeof measure>, blockTop: number): PlacedGroup {
  const { box } = m;
  const cx = slot.x + slot.w / 2 - (box.left + box.right) / 2;
  const label = g.labelled ? LABEL : 0;
  const cy = blockTop + g.notesAbove * NOTE + (g.flip ? label : 0) - box.top;
  const move = (p: Point): Point => ({ x: p.x + cx, y: p.y + cy });
  const bounds: Rect = { x: box.left + cx, y: box.top + cy, w: box.right - box.left, h: box.bottom - box.top };
  const labelY = g.flip ? bounds.y - LABEL / 2 - 2 : bounds.y + bounds.h + LABEL / 2 + 2;
  const belowStart = (g.labelled && !g.flip ? labelY + LABEL / 2 : bounds.y + bounds.h + 4) + NOTE / 2;
  const aboveStart = (g.flip ? bounds.y - label : bounds.y) - NOTE / 2 - 2;
  return {
    id: g.id,
    items: m.items.map(move),
    names: m.names.map(move),
    namesFit: namesFit(g, m.names),
    rows: m.rows.map(move),
    turns: m.turns,
    bounds,
    label: { x: slot.x + slot.w / 2, y: labelY },
    above: notes(g.notesAbove, slot.x + slot.w / 2, aboveStart, -1).reverse(),
    below: notes(g.notesBelow, slot.x + slot.w / 2, belowStart, 1),
    arcRoom: m.arc,
    slot,
  };
}

/** Whether each item's name keeps clear of its neighbours' (and, round a ring, the last of the first). */
function namesFit(g: GroupInput, names: Point[]): boolean {
  if (g.names === "none" || g.names === "inside" || names.length < 2) return true;
  const touch = (a: Point, b: Point) => Math.abs(a.x - b.x) < NAME_W + 2 && Math.abs(a.y - b.y) < NAME_H;
  const pairs = names.map((a, i) => [a, names[i + 1] ?? (g.layout === "circle" ? names[0]! : a)] as const);
  return !pairs.some(([a, b]) => a !== b && touch(a, b));
}

/** Centres of `n` lines of notes from `y`, going down (1) or up (-1). */
function notes(n: number, x: number, y: number, dir: 1 | -1): Point[] {
  return Array.from({ length: n }, (_, i) => ({ x, y: y + dir * i * NOTE }));
}
