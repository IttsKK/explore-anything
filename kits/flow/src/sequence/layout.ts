import type { Pt } from "../chart/geometry.ts";
import { FONT, type Measure } from "../chart/shapes.ts";

/** Vertical room every message keeps for its label, so ones that take no time don't stack. */
export const ROOM = 24;
/** The clock sits at the left, before the first actor's lifeline: this much room. */
export const CLOCK_ROOM = 66;
const PAD = 12;
const UNTIMED = 64;

export interface Timing {
  takes: number[];
  starts: number[];
  total: number;
}

export function timing(takes: number[]): Timing {
  const starts: number[] = [];
  let t = 0;
  for (const d of takes) {
    starts.push(t);
    t += Math.max(0, d);
  }
  return { takes: takes.map((d) => Math.max(0, d)), starts, total: t };
}

/** Where the playhead is in time: whole messages done, plus part of the one in flight. */
export function elapsedAt(at: number, t: Timing): number {
  const n = t.takes.length;
  const a = Math.max(0, Math.min(n, at));
  const i = Math.min(n - 1, Math.floor(a));
  return a >= n ? t.total : t.starts[i]! + (a - i) * t.takes[i]!;
}

export interface ActorBox {
  id: string;
  x: number;
  w: number;
  h: number;
  lines: string[];
  /** Font size of the name: smaller when columns are narrow. */
  size: number;
}

/** Words wrapped greedily to lines no wider than max. */
function lines(label: string, measure: Measure, size: number, max: number): string[] {
  const out: string[] = [];
  for (const word of label.split(" ")) {
    const last = out.at(-1);
    if (last !== undefined && measure(`${last} ${word}`, size, 600) <= max) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** An actor's name: two lines at full size if it fits its column, else up to three a little smaller. */
export function nameLines(label: string, measure: Measure, max: number): { lines: string[]; size: number } {
  const fits = (l: string[], size: number) => l.every((x) => measure(x, size, 600) <= max);
  const full = lines(label, measure, FONT.label, max);
  if (full.length <= 2 && fits(full, FONT.label)) return { lines: full, size: FONT.label };
  const small = lines(label, measure, 11.5, max);
  return { lines: small.slice(0, 3), size: 11.5 };
}

export interface SequenceLayout {
  actors: ActorBox[];
  x: Record<string, number>;
  head: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Pixels per unit of time. */
  k: number;
  /** Where each message starts, down the page, the room it takes, and how far its arrow falls (its time). */
  ys: number[];
  spans: number[];
  drops: number[];
  end: number;
  /** Whether a message got more room than its time (the model statement says so). */
  padded: boolean;
  timing: Timing;
  span: number;
}

export interface SequenceInput {
  actors: { id: string; label: string }[];
  takes: number[];
  /** The time the axis has to show: at least the total and every mark. */
  span: number;
  w: number;
  h: number;
  measure: Measure;
}

export function layoutSequence(input: SequenceInput): SequenceLayout {
  const { actors, w, h, measure } = input;
  const t = timing(input.takes);
  const n = t.takes.length;
  const right = w - PAD;
  // Columns start as far left as leaves the clock room before the first lifeline.
  const half = 1 / (2 * actors.length);
  const left = Math.max(PAD, (CLOCK_ROOM - (right - PAD) * half) / (1 - half));
  const col = (right - left) / actors.length;
  const boxes: ActorBox[] = actors.map((a, i) => {
    const { lines, size } = nameLines(a.label, measure, col - 12);
    const tw = Math.max(...lines.map((l) => measure(l, size, 600)));
    return { id: a.id, x: left + col * (i + 0.5), w: Math.min(col - 4, tw + 20), h: lines.length * (size + 3) + 14, lines, size };
  });
  const head = Math.max(...boxes.map((b) => b.h));
  const top = PAD + head + 30;
  const bottom = h - PAD - 8;
  const avail = Math.max(1, bottom - top);
  const room = Math.min(ROOM, avail / n);
  const span = Math.max(input.span, t.total);

  // The largest scale at which every message, its minimum room and the time after it all fit.
  const need = (k: number) => t.takes.reduce((sum, d) => sum + Math.max(room, d * k), 0) + Math.max(0, span - t.total) * k;
  let k = 0;
  if (span > 0) {
    let lo = 0;
    let hi = avail / span;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (need(mid) <= avail) lo = mid;
      else hi = mid;
    }
    k = lo;
  }
  const untimed = span === 0 ? Math.min(UNTIMED, avail / n) : 0;
  const spans = t.takes.map((d) => (span === 0 ? untimed : Math.max(room, d * k)));
  const ys: number[] = [];
  let y = top;
  for (const s of spans) {
    ys.push(y);
    y += s;
  }
  const drops = t.takes.map((d) => d * k);
  const padded = span > 0 && t.takes.some((d) => d * k < room - 0.5);
  return { actors: boxes, x: Object.fromEntries(boxes.map((b) => [b.id, b.x])), head, left, right, top, bottom, k, ys, spans, drops, end: y, padded, timing: t, span };
}

/** The room above message i's arrow, kept for its words; no time passes there. */
const padOf = (L: SequenceLayout, i: number) => L.spans[i]! - L.drops[i]!;

/** How far down the page a moment in time is: along the arrows. */
export function yOfTime(L: SequenceLayout, time: number): number {
  const { starts, takes, total } = L.timing;
  if (time >= total) return L.end + (time - total) * L.k;
  for (let i = 0; i < takes.length; i++) if (time < starts[i]! + takes[i]!) return L.ys[i]! + padOf(L, i) + (time - starts[i]!) * L.k;
  return L.end;
}

/** How much of message i has travelled when the playhead is `at`: it waits out the room above its arrow, then runs down it. */
export function partOf(L: SequenceLayout, i: number, at: number): number {
  const f = Math.max(0, Math.min(1, at - i));
  const drop = L.drops[i]!;
  const span = L.spans[i]!;
  if (f >= 1 || drop <= 0 || drop >= span) return f;
  return Math.max(0, Math.min(1, (f * span - (span - drop)) / drop));
}

/** How far down the playhead is, `at` messages in. */
export function yOfAt(L: SequenceLayout, at: number): number {
  const n = L.spans.length;
  const a = Math.max(0, Math.min(n, at));
  if (a >= n) return L.end;
  const i = Math.floor(a);
  return L.ys[i]! + (a - i) * L.spans[i]!;
}

/** The playhead position a point at height y means. */
export function atOfY(L: SequenceLayout, y: number): number {
  const n = L.spans.length;
  if (y <= L.top) return 0;
  for (let i = 0; i < n; i++) if (y < L.ys[i]! + L.spans[i]!) return i + (y - L.ys[i]!) / L.spans[i]!;
  return n;
}

/** A message's line: straight across and down, or a short loop out and back for work done in place. */
export function messagePath(L: SequenceLayout, i: number, from: string, to: string): Pt[] {
  const y1 = L.ys[i]! + L.spans[i]!;
  const y0 = y1 - (from === to ? Math.min(L.spans[i]!, Math.max(L.drops[i]!, 14)) : L.drops[i]!);
  const a = L.x[from]!;
  if (from !== to) return [{ x: a, y: y0 }, { x: L.x[to]!, y: y1 }];
  const out = 30;
  return Array.from({ length: 21 }, (_, j) => {
    const u = j / 20;
    const v = 1 - u;
    // A cubic from the lifeline out to the right and back, a little lower.
    return { x: a + 3 * u * v * out * 1.33, y: v * v * v * y0 + 3 * v * v * u * y0 + 3 * v * u * u * y1 + u * u * u * y1 };
  });
}

/**
 * Where a mark's words sit on its line: whichever end, above or below, crosses
 * the fewest arrows and their words. Ties keep the first: above, at the right.
 */
export function markSpot(L: SequenceLayout, paths: Pt[][], words: { x: number; y: number; w: number }[], y: number, width: number): { x: number; y: number; anchor: "start" | "end" } {
  const dots: Pt[] = [];
  for (const p of paths)
    for (let i = 1; i < p.length; i++)
      for (let k = 0; k <= 8; k++) dots.push({ x: p[i - 1]!.x + ((p[i]!.x - p[i - 1]!.x) * k) / 8, y: p[i - 1]!.y + ((p[i]!.y - p[i - 1]!.y) * k) / 8 });
  const spots = [
    { x: L.right, y: y - 6, anchor: "end" as const },
    { x: CLOCK_ROOM, y: y - 6, anchor: "start" as const },
    { x: L.right, y: y + 15, anchor: "end" as const },
    { x: CLOCK_ROOM, y: y + 15, anchor: "start" as const },
  ];
  const score = (s: (typeof spots)[number]) => {
    const x0 = s.anchor === "end" ? s.x - width : s.x;
    const box = { x0: x0 - 4, x1: x0 + width + 4, y0: s.y - 13, y1: s.y + 4 };
    const hits = dots.filter((d) => d.x > box.x0 && d.x < box.x1 && d.y > box.y0 && d.y < box.y1).length;
    const over = words.filter((w) => w.x < box.x1 && w.x + w.w > box.x0 && Math.abs(w.y - s.y) < 16).length;
    return hits + over * 10;
  };
  return spots.reduce((best, s) => (score(s) < score(best) ? s : best));
}

/** A message's words: above the middle, on the side where the arrow falls away beneath them; beside a loop. */
export function messageWords(points: Pt[], self: boolean): { x: number; y: number; anchor: "start" | "end" } {
  const a = points[0]!;
  const b = points.at(-1)!;
  if (self) return { x: a.x + 36, y: (a.y + b.y) / 2 + 4, anchor: "start" };
  const right = b.x >= a.x;
  return { x: (a.x + b.x) / 2 + (right ? 6 : -6), y: (a.y + b.y) / 2 - 6, anchor: right ? "start" : "end" };
}
