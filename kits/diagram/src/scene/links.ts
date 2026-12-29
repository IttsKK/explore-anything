import type { LinkSet } from "./spec.ts";

/** One link: item `a` of the set's group to item `b` (of the same group, or of 'to'), counting from 0. */
export type Pair = readonly [a: number, b: number];

/**
 * Every link a pattern makes among `n` items (or from `n` items to `m` others),
 * in the order a reveal shows them. All pairs go item by item, A–B, A–C, …
 * then B–C, …, so counting them person by person gives 4 + 3 + 2 + 1.
 */
export function patternPairs(link: Pick<LinkSet, "pattern" | "pairs">, n: number, m?: number): Pair[] {
  if (link.pattern === "rounds" && m === undefined) return roundsOf(n).flatMap((r) => r.pairs);
  const out: Pair[] = [];
  const between = m !== undefined;
  switch (link.pattern) {
    case "all-pairs":
      for (let a = 0; a < n; a++) {
        if (between) for (let b = 0; b < m; b++) out.push([a, b]);
        else for (let b = a + 1; b < n; b++) out.push([a, b]);
      }
      break;
    case "chain":
      for (let a = 0; a + 1 < n; a++) out.push([a, a + 1]);
      break;
    case "ring":
      for (let a = 0; a + 1 < n; a++) out.push([a, a + 1]);
      // Two items are already joined; a loop needs three.
      if (n >= 3) out.push([n - 1, 0]);
      break;
    case "star":
      if (between) for (let b = 0; b < m && n > 0; b++) out.push([0, b]);
      else for (let b = 1; b < n; b++) out.push([0, b]);
      break;
    case "one-to-one":
      for (let a = 0; a < Math.min(n, m ?? 0); a++) out.push([a, a]);
      break;
    case "list":
      // Pairs naming items the group doesn't have (yet: counts can be live) wait until it does.
      for (const [a, b] of link.pairs ?? []) if (a <= n && b <= (m ?? n) && (between || a !== b)) out.push([a - 1, b - 1]);
      break;
  }
  return out;
}

/** One round of a round-robin: its games, by slot, and who sits it out. */
export interface Round {
  /** Games this round. A slot's two ends each move one place round the table from one round to the next. */
  pairs: Pair[];
  /** Each game's slot, the same slot carrying on from round to round. */
  slots: number[];
  /** The item with no game this round (odd counts), or undefined. */
  bye: number | undefined;
}

/** Rounds a round-robin of `n` needs: n − 1 when n is even, n when odd (each round someone sits out). */
export const roundCount = (n: number): number => (n < 2 ? 0 : n % 2 === 0 ? n - 1 : n);

/**
 * A round-robin of `n` items split into rounds where nobody plays twice, by the circle method:
 * the last item stays put while the others turn one place a round (with an odd count, an empty
 * seat stays put and whoever faces it has a bye). Every pair meets exactly once.
 * Round r (from 0): slot 0 is r against the fixed seat; slot i is r + i against r − i, round
 * the n − 1 (or n) turning seats.
 */
export function roundsOf(n: number): Round[] {
  const seats = n % 2 === 0 ? n : n + 1;
  const turning = seats - 1;
  const fixed = seats - 1;
  const out: Round[] = [];
  for (let r = 0; r < roundCount(n); r++) {
    const pairs: Pair[] = [];
    const slots: number[] = [];
    let bye: number | undefined;
    for (let i = 0; i < seats / 2; i++) {
      const a = (r + i) % turning;
      const b = i === 0 ? fixed : (r - i + turning) % turning;
      if (b >= n) bye = a;
      else {
        pairs.push([a, b]);
        slots.push(i);
      }
    }
    out.push({ pairs, slots, bye });
  }
  return out;
}

/** Which round a possibly fractional, possibly out-of-range `round` (from 1) shows: 0 for none, else 1 to the last. */
export function roundShown(round: number, n: number): number {
  const r = Math.round(round);
  return r < 1 ? 0 : Math.min(r, roundCount(n));
}

/** How many of `total` links are drawn: `shown` counts whole links (2.6 draws 2); none given draws them all. */
export function visibleCount(shown: number | undefined, total: number): number {
  if (shown === undefined) return total;
  return Math.max(0, Math.min(total, Math.floor(shown + 1e-9)));
}

/** Whole items in a group, from a count that may be live (and so fractional for a moment). */
export const wholeCount = (count: number): number => Math.max(0, Math.round(count));
