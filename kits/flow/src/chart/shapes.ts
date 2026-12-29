import { lerp, resample, type Pt } from "./geometry.ts";
import type { Shape } from "./schema.ts";

/** Measures text in px: the view uses the real font; tests use an estimate. */
export type Measure = (text: string, px: number, weight: number) => number;
export const estimate: Measure = (text, px) => text.length * px * 0.56;

/** Type on the stage (docs/kits/style.md): 13px labels, smaller notes. */
export const FONT = { label: 13, sub: 11.5, value: 12.5, edge: 12, word: 12 } as const;
const LINE = 16;
const MIN_W = 56;
const MAX_W = 150;

export interface NodeBox {
  /** Natural size, before the chart is scaled to fit. */
  w: number;
  h: number;
  lines: string[];
  sub: boolean;
  value: boolean;
  /** An icon above the words. */
  icon: boolean;
}

/** An icon's row in a node, and how big it's drawn. */
export const ICON_ROW = 26;
export const ICON_PX = 20;

/** Splits a label into two lines at the space nearest its middle. */
export function wrap(label: string, measure: Measure, max: number): string[] {
  if (measure(label, FONT.label, 600) <= max) return [label];
  const spaces = [...label.matchAll(/ /g)].map((m) => m.index!);
  if (!spaces.length) return [label];
  const mid = label.length / 2;
  const at = spaces.reduce((best, i) => (Math.abs(i - mid) < Math.abs(best - mid) ? i : best));
  return [label.slice(0, at), label.slice(at + 1)];
}

interface Sizable {
  label: string;
  sub?: string | undefined;
  shape: Shape;
  value?: number | undefined;
  icon?: string | undefined;
}

/** How big a node's shape is, from its words. Compact boxes wrap sooner and pad less. */
export function nodeBox(n: Sizable, measure: Measure, compact: boolean, showSub: boolean): NodeBox {
  const pad = compact ? 9 : 12;
  // A diamond grows twice as fast as its words, so its label wraps sooner.
  const lines = wrap(n.label, measure, n.shape === "diamond" ? 76 : (compact ? 104 : MAX_W) - 2 * pad);
  const sub = showSub && n.sub !== undefined && !compact;
  const value = n.value !== undefined;
  const icon = n.icon !== undefined;
  const widths = [...lines.map((l) => measure(l, FONT.label, 600)), sub ? measure(n.sub!, FONT.sub, 500) : 0, value ? 48 : 0, icon ? ICON_PX : 0];
  const tw = Math.max(...widths);
  const th = lines.length * LINE + (sub ? 14 : 0) + (value ? 17 : 0) + (icon ? ICON_ROW : 0);
  const padY = compact ? 7 : 9;
  switch (n.shape) {
    case "circle": {
      const d = Math.max(40, tw + 14, th + 12);
      return { w: d, h: d, lines, sub, value, icon };
    }
    case "diamond":
      return { w: Math.max(MIN_W + 16, (tw * (th + 28)) / 28 + 8), h: th + 28, lines, sub, value, icon };
    case "pill":
      return { w: Math.max(MIN_W, Math.min(MAX_W + 16, tw + 2 * pad + 12)), h: th + 2 * padY, lines, sub, value, icon };
    case "store":
      return { w: Math.max(MIN_W, Math.min(MAX_W, tw + 2 * pad)), h: th + 2 * padY + 8, lines, sub, value, icon };
    default:
      return { w: Math.max(MIN_W, Math.min(MAX_W, tw + 2 * pad)), h: th + 2 * padY, lines, sub, value, icon };
  }
}

export interface Placed {
  shape: Shape;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Whether a point is inside a node's outline, grown by `pad`. */
export function inside(n: Placed, p: Pt, pad = 0): boolean {
  const dx = Math.abs(p.x - n.x);
  const dy = Math.abs(p.y - n.y);
  const hw = n.w / 2 + pad;
  const hh = n.h / 2 + pad;
  switch (n.shape) {
    case "circle":
      return (dx / hw) ** 2 + (dy / hh) ** 2 <= 1;
    case "diamond":
      return dx / hw + dy / hh <= 1;
    case "pill": {
      const r = n.h / 2;
      if (dx <= n.w / 2 - r) return dy <= hh;
      return Math.hypot(dx - (n.w / 2 - r), dy) <= r + pad;
    }
    default:
      return dx <= hw && dy <= hh;
  }
}

/** Where the segment a → b crosses the outline, a inside and b outside. */
function crossing(n: Placed, a: Pt, b: Pt, pad: number): Pt {
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 18; k++) {
    const mid = (lo + hi) / 2;
    if (inside(n, lerp(a, b, mid), pad)) lo = mid;
    else hi = mid;
  }
  return lerp(a, b, hi);
}

/** Trims a line that runs centre to centre so it starts and ends on the two outlines (plus a gap). */
export function clipEnds(line: Pt[], a: Placed | undefined, b: Placed | undefined, gapA = 0, gapB = 0): Pt[] {
  // Enough points that each end has one inside its box and one past it, even on a straight link.
  const p = line.length < 24 ? resample(line, 24) : line;
  let start = 0;
  let end = p.length - 1;
  let first = p[0]!;
  let last = p[end]!;
  if (a) {
    while (start < end && inside(a, p[start]!, gapA)) start++;
    if (start > 0) first = crossing(a, p[start - 1]!, p[start]!, gapA);
    else first = p[0]!;
  }
  if (b) {
    while (end > start && inside(b, p[end]!, gapB)) end--;
    if (end < p.length - 1) last = crossing(b, p[end + 1]!, p[end]!, gapB);
  }
  if (end < start) return [first, last];
  return [first, ...p.slice(start, end + 1), last].filter((q, i, all) => i === 0 || Math.hypot(q.x - all[i - 1]!.x, q.y - all[i - 1]!.y) > 0.01);
}
