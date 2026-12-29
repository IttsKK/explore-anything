import type { GridShape, KeyEntry } from "./kinds.ts";

/**
 * Grid addressing: which cell is row n, column m, and which is the i-th in counting
 * order, for any starting corner, back and forth (snake) or not. Cells are (r, c) with
 * r counted from the top and c from the left, as `cells` is written.
 */

export type Corner = NonNullable<GridShape["from"]>;
export interface Cell {
  r: number;
  c: number;
}

export interface Addressing {
  rows: number;
  cols: number;
  from: Corner;
  snake: boolean;
}

const startsTop = (from: Corner) => from.startsWith("top");
const startsLeft = (from: Corner) => from.endsWith("left");

/** Row number n (1-based, from the `from` corner) as r from the top. */
export const rowIndex = (a: Addressing, n: number) => (startsTop(a.from) ? n - 1 : a.rows - n);
export const colIndex = (a: Addressing, m: number) => (startsLeft(a.from) ? m - 1 : a.cols - m);
/** The other way: r from the top as its row number. */
export const rowNumber = (a: Addressing, r: number) => (startsTop(a.from) ? r + 1 : a.rows - r);
export const colNumber = (a: Addressing, c: number) => (startsLeft(a.from) ? c + 1 : a.cols - c);

/** The i-th cell in counting order (0-based): along row 1 away from the corner, then row 2 (back again, with snake). */
export function cellAt(a: Addressing, i: number): Cell {
  const row = Math.floor(i / a.cols);
  const j = i % a.cols;
  const m = a.snake && row % 2 === 1 ? a.cols - j : j + 1;
  return { r: rowIndex(a, row + 1), c: colIndex(a, m) };
}

/** Where cell (r, c) comes in counting order. */
export function orderOf(a: Addressing, cell: Cell): number {
  const row = rowNumber(a, cell.r) - 1;
  const m = colNumber(a, cell.c);
  const j = a.snake && row % 2 === 1 ? a.cols - m : m - 1;
  return row * a.cols + j;
}

/** A count from a live value, whole and within the grid. */
export const wholeShown = (shown: number | undefined, total: number) => (shown === undefined || !Number.isFinite(shown) ? undefined : Math.max(0, Math.min(total, Math.round(shown))));

/** What each symbol shows: the key's entry, or without a key, '.' and ' ' empty and anything else itself. */
export function markOf(g: GridShape, ch: string): KeyEntry {
  if (g.key) return g.key[ch] ?? { mark: "none" };
  return ch === "." || ch === " " ? { mark: "none" } : { mark: "letter" };
}

/** Which edge numbers to write when cells are `px` wide: all of them, every 2nd, or every 5th. */
export function numberEvery(px: number): number {
  if (px >= 16) return 1;
  if (px >= 9) return 2;
  return 5;
}

/** The symbols as rows of characters, padded to the grid's size. */
export function symbols(g: GridShape): string[][] {
  return Array.from({ length: g.rows }, (_, r) => {
    const row = [...(g.cells?.[r] ?? "")];
    return Array.from({ length: g.cols }, (_, c) => row[c] ?? " ");
  });
}
