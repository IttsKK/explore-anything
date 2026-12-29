/**
 * Dragging a divider on the pool bar: moves weight between the two slices
 * either side of it, so the divider lands under the pointer.
 */

export interface Side {
  /** The raw weight now. */
  w: number;
  /** A drag can write it (a plain number, or a bare value name). */
  writable: boolean;
  /** It follows a formula (e.g. 100 − p): it moves when its neighbour does. */
  live: boolean;
}

/**
 * New weights for the slices left (`a`) and right (`b`) of divider `x` (0–1 along
 * the bar), given the weight before them (`before`) and the total of all weights.
 * Returns only the weights that can be written. A writable side next to a formula
 * (p beside 100 − p) assumes the total holds, as it does for that pair; next to a
 * plain number it solves for the total that moves with it.
 */
export function moveDivider(x: number, before: number, a: Side, b: Side, total: number): { a?: number; b?: number } {
  const room = a.w + b.w;
  const want = Math.max(0, Math.min(1, x));
  if (a.writable && b.writable) {
    const na = Math.max(0, Math.min(room, want * total - before));
    return { a: tidy(na), b: tidy(room - na) };
  }
  if (a.writable) {
    if (b.live) return { a: tidy(Math.max(0, Math.min(room, want * total - before))) };
    // before + a' = want · (total − a + a')  →  a' = (want · (total − a) − before) / (1 − want)
    const rest = total - a.w;
    return { a: tidy(want >= 1 ? a.w + rest * 9 : Math.max(0, (want * rest - before) / (1 - want))) };
  }
  if (b.writable) {
    if (a.live) return { b: tidy(Math.max(0, Math.min(room, room - (want * total - before)))) };
    // before + a = want · (total − b + b')  →  b' = (before + a) / want − (total − b)
    const rest = total - b.w;
    return { b: tidy(want <= 0 ? b.w + rest * 9 : Math.max(0, (before + a.w) / want - rest)) };
  }
  return {};
}

/** Keeps weights readable: three significant figures. */
const tidy = (v: number) => (v === 0 ? 0 : Number(v.toPrecision(3)));

/**
 * Dragging a recipient's column: the divider position (0–1 along the bar) that gives
 * recipient `side` of the pair either side of a divider `target` (a fraction of all
 * weights), moving share only between the two of them. `before` is the weight left of
 * the pair, `room` the pair's combined weight, `total` all weights. Feed it to moveDivider.
 */
export function columnDivider(target: number, side: "a" | "b", before: number, room: number, total: number): number {
  if (total <= 0) return 0;
  const pair = room / total;
  const t = Math.max(0, Math.min(pair, target));
  return before / total + (side === "a" ? t : pair - t);
}
