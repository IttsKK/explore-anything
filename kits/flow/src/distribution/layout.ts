/**
 * flow.distribution, the geometry: the pool bar along the top, the hub below
 * it, and a column per recipient. Every column is drawn to one scale, full =
 * the whole pool, so the fills always add up to what was handed out.
 */
import { FONT, wrap, type Measure } from "../chart/shapes.ts";
import type { Pt } from "../chart/geometry.ts";
import type { Frame, Plan } from "./model.ts";

export const PAD = 12;
const BAR_Y = 30;
export const BAR_H = 24;
const HUB_H = 24;
const LINE = 16;
const LEGEND = 20;

export interface Column {
  cx: number;
  x: number;
  w: number;
  lines: string[];
}

export interface Layout {
  w: number;
  h: number;
  bar: { x: number; y: number; w: number; h: number };
  hub: { x: number; y: number; w: number } | undefined;
  /** Top and bottom of every column. */
  top: number;
  bottom: number;
  cols: Column[];
  /** Where the labels start, and the key's row (when there are rounds). */
  labelY: number;
  legendY: number;
  dot: number;
}

export function layout(opts: { w: number; h: number; labels: string[]; via: string | undefined; measure: Measure }): Layout {
  const { w, h, labels, measure } = opts;
  const n = labels.length;
  const bar = { x: PAD, y: BAR_Y, w: Math.max(40, w - 2 * PAD), h: BAR_H };
  const slot = bar.w / n;
  const lines = labels.map((l) => wrap(l, measure, slot - 8));
  const rows = Math.max(...lines.map((l) => l.length));
  // The key goes first when height is short: the columns matter more.
  const legend = opts.via !== undefined && h >= 340 ? LEGEND : 0;
  const bottom = h - PAD - legend - rows * LINE - 6;
  const hubW = opts.via !== undefined ? measure(opts.via, FONT.word, 650) + 70 : 0;
  // The hub sits halfway between the bar and the columns' numbers, with room either side.
  // Short panels pull the hub up under the bar, leaving the height to the columns.
  const tight = h < 320;
  const room = opts.via !== undefined ? (h >= 380 ? 34 : tight ? 10 : 18) + HUB_H : 0;
  const top = Math.min(bottom - 40, BAR_Y + BAR_H + (h >= 380 ? 30 : tight ? 24 : 26) + room);
  const hub = opts.via !== undefined ? { x: w / 2, y: Math.max(BAR_Y + BAR_H + 9 + HUB_H / 2, BAR_Y + BAR_H + (top - 22 - BAR_Y - BAR_H) / 2), w: Math.min(w - 2 * PAD, hubW) } : undefined;
  const cw = Math.max(18, Math.min(76, slot * 0.6));
  const cols = labels.map((_, i) => {
    const cx = bar.x + slot * (i + 0.5);
    return { cx, x: cx - cw / 2, w: cw, lines: lines[i]! };
  });
  return { w, h, bar, hub, top, bottom, cols, labelY: bottom + 8, legendY: legend ? h - PAD - LEGEND / 2 + 2 : -1, dot: cw < 40 ? 3.2 : 4 };
}

/** Where each slice of the pool bar starts and ends, in px. */
export function slices(L: Layout, shares: number[]): { x0: number; x1: number }[] {
  let at = L.bar.x;
  return shares.map((s) => {
    const x0 = at;
    at += s * L.bar.w;
    return { x0, x1: at };
  });
}

/** The y of the top of a column's fill, for an amount out of `scale` (a full column). */
export const levelY = (L: Layout, amount: number, scale: number) => L.bottom - (scale > 0 ? Math.min(1, amount / scale) : 0) * (L.bottom - L.top);

/** A steady pseudo-random number in 0–1 for dot `k` of stream `s`: dots don't all fly one line. */
export function jitter(s: number, k: number, salt = 0): number {
  const x = Math.sin((s + 1) * 127.1 + (k + 1) * 311.7 + salt * 74.7) * 43758.5453;
  return x - Math.floor(x);
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
});
const cubic = (a: Pt, c1: Pt, c2: Pt, b: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
  };
};

/** Every dot in flight, placed: from its slice of the pool (or its column) to the top of the column it joins. */
export function dotsAt(L: Layout, p: Plan, fr: Frame, levels: number[]): (Pt & { key: string; o: number })[] {
  const sl = slices(L, p.shares);
  return fr.flying.map((d) => {
    const st = p.streams[d.hop]![d.stream]!;
    const to = L.cols[st.to]!;
    const end = { x: to.cx + (jitter(d.stream, d.k, 1) - 0.5) * to.w * 0.55, y: levels[st.to]! - L.dot - 1 };
    const t = ease(d.t);
    let pt: Pt;
    if (st.from < 0) {
      const s = sl[st.to]!;
      const a = { x: s.x0 + (s.x1 - s.x0) * (0.2 + 0.6 * jitter(d.stream, d.k)), y: L.bar.y + L.bar.h * 0.6 };
      const dy = end.y - a.y;
      pt = cubic(a, { x: a.x, y: a.y + dy * 0.55 }, { x: end.x, y: end.y - dy * 0.55 }, end, t);
    } else {
      const from = L.cols[st.from]!;
      const a = { x: from.cx + (jitter(d.stream, d.k, 2) - 0.5) * from.w * 0.55, y: levels[st.from]! - L.dot - 1 };
      const hub = L.hub ?? { x: L.w / 2, y: L.top - 30 };
      const mid = { x: hub.x + (jitter(d.stream, d.k, 3) - 0.5) * 16, y: hub.y };
      pt = t < 0.5 ? quad(a, { x: a.x, y: mid.y }, mid, t * 2) : quad(mid, { x: end.x, y: mid.y }, end, t * 2 - 1);
    }
    // A dot grows out of where it leaves and melts into where it lands.
    const o = Math.min(1, d.t / 0.08, (1 - d.t) / 0.08);
    return { ...pt, key: `${d.hop}:${d.stream}:${d.k}`, o };
  });
}
