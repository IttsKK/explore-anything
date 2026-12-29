/** The loose heap ('pile') and the staircase ('steps') arrangements, beside layout.ts. Pure. */

export interface Point {
  x: number;
  y: number;
}

/** The pile's spiral: spacing between neighbours, in item sizes. */
const PILE = 0.64;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** A pile spreads a little wider in a wide slot (or taller in a tall one), like things dropped on a table. */
function pileStretch(room: { w: number; h: number }) {
  return { ax: clamp(room.w / room.h, 1, 1.35), ay: clamp(room.h / room.w, 1, 1.35) };
}

/** The largest item size at which a pile of `n` fits `room`. */
export function pileFit(n: number, room: { w: number; h: number }): number {
  const { ax, ay } = pileStretch(room);
  const reach = PILE * Math.sqrt(n);
  return Math.min(room.w / 2 / (ax * reach + 0.5), room.h / 2 / (ay * reach + 0.5));
}

/** A pile of `n` items of size `s` about (0, 0), each with a slight turn. */
export function pileItems(n: number, s: number, room: { w: number; h: number }): { items: Point[]; turns: number[] } {
  const { ax, ay } = pileStretch(room);
  const items: Point[] = [];
  const turns: number[] = [];
  for (let i = 0; i < n; i++) {
    // A sunflower spiral packs evenly and keeps each item where it was as the pile grows.
    const r = PILE * s * Math.sqrt(i + 0.5);
    const a = i * GOLDEN;
    items.push({ x: ax * r * Math.cos(a) + (noise(i, 1) - 0.5) * 0.16 * s, y: ay * r * Math.sin(a) + (noise(i, 2) - 0.5) * 0.16 * s });
    turns.push((noise(i, 3) - 0.5) * 40);
  }
  return { items, turns };
}

/** A fixed pseudo-random number in [0, 1) per item: the same pile every time. */
function noise(i: number, salt: number): number {
  const v = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Where each row's name goes: `gap` left of the row's first item, top row first. */
export function rowStarts(items: Point[], gap: number): Point[] {
  const rows = new Map<number, Point>();
  for (const p of items) {
    const y = Math.round(p.y * 10) / 10;
    const seen = rows.get(y);
    if (!seen || p.x - gap < seen.x) rows.set(y, { x: p.x - gap, y: p.y });
  }
  return [...rows.values()].sort((a, b) => a.y - b.y);
}

/**
 * A staircase of `n` items: rows of k, k − 1, … 1 from the top, lined up on the left, with
 * k the fewest that hold them all (the last row may be short). 10 is 4 + 3 + 2 + 1.
 */
export function stepRows(n: number): { cols: number; cells: [number, number][] } {
  let cols = 0;
  while ((cols * (cols + 1)) / 2 < n) cols++;
  const cells: [number, number][] = [];
  for (let r = 0; cells.length < n; r++) for (let c = 0; c < cols - r && cells.length < n; c++) cells.push([c, r]);
  return { cols: Math.max(1, cols), cells };
}
