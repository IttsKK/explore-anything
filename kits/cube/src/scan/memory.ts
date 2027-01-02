import type { Vec } from "../model/cube.ts";
import { at, type Flat } from "./grid.ts";
import { lab } from "./lab.ts";
import type { Fits } from "./light.ts";
import type { Held } from "./track.ts";
import { cross, dot, OUTS, times, type V3 } from "./pose.ts";

/** Where each square was before a side is turned a quarter clockwise, 0 to 3 times. */
export const QUARTERS = [0, 1, 2, 3].map((n) => { let from = [0, 1, 2, 3, 4, 5, 6, 7, 8]; for (let i = 0; i < n; i++) from = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((k) => from[k]!); return from; });

/** Enough plain looks at a square to believe it. */
const ENOUGH = 2.4;
/** Looks count for less as newer ones come in, so a mistake fades. */
const KEEP = 14;

/** One side of the cube, put together from every look at it: a square covered in one is seen in another. */
export class Known {
  readonly fits: Fits = Array.from({ length: 9 }, () => [0, 0, 0, 0, 0, 0]);
  readonly weight: number[] = new Array<number>(9).fill(0);
  /** The colour each square has been, as lightness, green to red and blue to yellow, times its weight. */
  private seen: Vec[] = Array.from({ length: 9 }, () => [0, 0, 0]);
  looks = 0;
  /** The last look that added to it. */
  last = 0;

  /** Where it was first seen, in the picture, until it's seen anywhere else. */
  spot: Place | undefined;

  /** How badly each colour fits a square, on average over the looks. */
  mean(i: number): number[] { const w = this.weight[i] || 1; return this.fits[i]!.map((v) => v / w); }
  /** How badly each colour fits its squares in the light all the sides are in, once that's been worked out. */
  lit: Fits | undefined;
  /** What each square was last said to look like, so two near ones don't swap back and forth on screen. */
  private said: number[] = new Array<number>(9).fill(-1);
  /** The colour a square looks like, by its place in FACES. It changes its mind only for one that's plainly nearer. */
  like(i: number): number {
    const m = this.lit?.[i] ?? this.mean(i);
    const now = best(m);
    const was = this.said[i]!;
    return (this.said[i] = was < 0 || m[was]! > (this.lit ? 35 : 70) ? now : was);
  }
  colour(i: number): Vec | undefined { const w = this.weight[i]!; return w > 0.2 ? (this.seen[i]!.map((v) => v / w) as Vec) : undefined; }
  /** How much of it is known, 0 to 1. */
  get sure(): number { return this.weight.reduce((n, w) => n + Math.min(1, w / ENOUGH), 0) / 9; }
  get done(): boolean { return this.weight.every((w) => w >= ENOUGH); }
  clear(i: number): number { return Math.min(1, this.weight[i]! / ENOUGH); }
  add(f: Flat, fits: Fits, turns: number, now: number): void {
    // Light slides off a side seen at a slant, so its colours are worth less than from straight on.
    const slant = 0.2 + 0.8 * Math.min(1, squareness(f) / 0.8) ** 2;
    QUARTERS[turns]!.forEach((from, i) => {
      if (f.clear[from]! < 0.2) return;
      const w = f.clear[from]! ** 2 * slant;
      const old = Math.min(1, KEEP / (this.weight[i]! + 1e-9));
      this.weight[i] = this.weight[i]! * old + w;
      this.fits[i] = this.fits[i]!.map((v, k) => v * old + w * fits[from]![k]!);
      const c = lab(f.colours[from]!);
      this.seen[i] = this.seen[i]!.map((v, k) => v * old + w * c[k]!) as Vec;
    });
    const spot = spotOf(f.map);
    if (!this.looks) this.spot = spot; else if (this.spot && !alike(this.spot, spot)) this.spot = undefined;
    this.looks++;
    this.last = now;
  }
  /** Everything seen of another that turned out to be this one. */
  take(k: Known, turns: number): void {
    QUARTERS[turns]!.forEach((from, i) => {
      this.weight[i]! += k.weight[from]!;
      this.fits[i] = this.fits[i]!.map((v, c) => v + k.fits[from]![c]!);
      this.seen[i] = this.seen[i]!.map((v, c) => v + k.seen[from]![c]!) as Vec;
    });
    this.looks += k.looks;
    this.last = Math.max(this.last, k.last);
  }
  /** Less sure of all of it, so new looks can outvote it. */
  doubt(): void { this.weight.forEach((w, i) => { this.weight[i] = w * 0.15; this.fits[i] = this.fits[i]!.map((v) => v * 0.15); this.seen[i] = this.seen[i]!.map((v) => v * 0.15) as Vec; }); }
}

/** 1 for a side facing the camera, less the more it's tilted away. */
export function squareness({ map }: Flat): number {
  const [l, r, u, d] = [at(map, -1, 0), at(map, 1, 0), at(map, 0, -1), at(map, 0, 1)];
  const [a, b] = [[r[0] - l[0], r[1] - l[1]], [d[0] - u[0], d[1] - u[1]]] as const;
  // How much of the square's area is left, for how long its longest way across is.
  const [p, q, s] = [a[0]! ** 2 + b[0]! ** 2, a[1]! ** 2 + b[1]! ** 2, a[0]! * a[1]! + b[0]! * b[1]!];
  const root = Math.sqrt((p - q) ** 2 + 4 * s * s);
  return Math.sqrt(Math.max(0, (p + q - root) / (p + q + root)));
}

/** Two sides seen meeting: this edge of one against that edge of the other. Edges: 0 top, 1 right, 2 bottom, 3 left. */
export interface Link { a: Known; edgeA: number; b: Known; edgeB: number; seen: number }
export interface Spotted { flat: Flat; fits: Fits; of?: Known; /** Quarter turns from how it's seen to how it's remembered. */ turns: number }

/** Every side seen so far. Nothing is thrown away for one bad look: what's seen most wins. */
export class Memory {
  known: Known[] = [];
  links: Link[] = [];
  private now = 0;
  /** While the cube's being followed: which side is on each of its directions, and which way that side's own across points. */
  private slots = new Map<number, { of: Known; across: V3; odd: number }>();
  private run = 0;

  /** Adds what a followed cube shows. Which side is which carries on from the last look, whatever the light does to its colours. */
  follow(held: Held, named: Fits[]): Spotted[] {
    if (held.run !== this.run) { this.run = held.run; this.slots.clear(); }
    this.now++;
    const out = held.sides.map(({ out: o, flat, x, y }, s): Spotted => {
      const fits = named[s]!;
      const ways = [x, times(y, -1), times(x, -1), y];
      let slot = this.slots.get(o);
      if (slot) {
        const turns = ways.findIndex((w) => dot(w, slot!.across) > 0.5);
        // It can look wrong for a moment, in a blur. For longer, and it was never that side.
        if (turns < 0 || differ(slot.of, flat, fits, turns, true) === undefined) { if (++slot.odd > (flat.found > 7 ? 2 : 5)) this.slots.delete(o); return { flat, fits, turns: 0 }; }
        slot.odd = Math.max(0, slot.odd - 1);
        slot.of.add(flat, fits, turns, this.now);
        return { flat, fits, of: slot.of, turns };
      }
      if (flat.clear[4]! < 0.25 || flat.found < 5) return { flat, fits, turns: 0 };
      const taken = new Set([...this.slots.values()].map((v) => v.of));
      let best = this.match(flat, fits, taken);
      if (!best) { const of = new Known(); this.known.push(of); best = { of, turns: 0 }; }
      best.of.add(flat, fits, best.turns, this.now);
      slot = { of: best.of, across: ways[best.turns]!, odd: 0 };
      this.slots.set(o, slot);
      return { flat, fits, ...best };
    });
    // Two sides seen at once share an edge, and it's known which.
    const both = held.sides.filter((h, s) => out[s]!.of && h.flat.found > 3);
    for (let i = 0; i < both.length; i++) for (let j = i + 1; j < both.length; j++) {
      const [a, b] = [this.slots.get(both[i]!.out), this.slots.get(both[j]!.out)];
      if (a && b) this.meet(a.of, edgeTo(a.across, both[i]!.out, both[j]!.out), b.of, edgeTo(b.across, both[j]!.out, both[i]!.out));
    }
    if (this.now % 6 === 0) this.join();
    // Nor was something that only ever was where the room has something like it.
    this.known = this.known.filter((k) => (k.looks > 5 || this.now - k.last < 40 || this.plain(k)) && !(k.spot && held.room.some((r) => alike(r, k.spot!))));
    // A direction whose side has been forgotten is open again, or later looks at it would go to something no longer kept.
    for (const [o, s] of this.slots) if (!this.known.includes(s.of)) this.slots.delete(o);
    return out;
  }
  private match(flat: Flat, fits: Fits, not?: Set<Known>): { of: Known; turns: number } | undefined {
    let best: { of: Known; turns: number; miss: number } | undefined;
    for (const of of this.known) for (let turns = 0; turns < 4 && !not?.has(of); turns++) {
      const miss = differ(of, flat, fits, turns);
      if (miss !== undefined && (!best || miss < best.miss)) best = { of, turns, miss };
    }
    return best && { of: best.of, turns: best.turns };
  }
  /** One side remembered twice, as when its middle looked white once and yellow later: the two become one. */
  private join(): void {
    for (const a of this.known) for (const b of this.known) {
      if (a === b || a.looks < b.looks || b.looks < 3 || a.last === b.last) continue;
      const turns = [0, 1, 2, 3].filter((t) => twins(a, b, t));
      if (turns.length !== 1) continue;
      const t = turns[0]!;
      a.take(b, t);
      this.known = this.known.filter((k) => k !== b);
      for (const s of this.slots.values()) if (s.of === b) this.slots.clear();
      const old = this.links.filter((l) => l.a === b || l.b === b);
      this.links = this.links.filter((l) => !old.includes(l));
      for (const l of old) { const [x, y] = [l.a === b, l.b === b]; if (l.a !== a && l.b !== a) this.meet(x ? a : l.a, x ? (l.edgeA + t) % 4 : l.edgeA, y ? a : l.b, y ? (l.edgeB + t) % 4 : l.edgeB, l.seen); }
      return;
    }
  }
  private meet(a: Known, edgeA: number, b: Known, edgeB: number, seen = 1): void {
    const had = this.links.find((l) => (l.a === a && l.b === b && l.edgeA === edgeA && l.edgeB === edgeB) || (l.a === b && l.b === a && l.edgeA === edgeB && l.edgeB === edgeA));
    if (had) had.seen += seen; else this.links.push({ a, edgeA, b, edgeB, seen });
  }

  add(flats: Flat[], named: Fits[]): Spotted[] {
    this.now++;
    const out = flats.map((flat, s): Spotted => {
      const fits = named[s]!;
      if (flat.clear[4]! < 0.25) return { flat, fits, turns: 0 };
      let best = this.match(flat, fits);
      if (!best && flat.found >= 5) { const of = new Known(); this.known.push(of); best = { of, turns: 0 }; }
      if (!best) return { flat, fits, turns: 0 };
      best.of.add(flat, fits, best.turns, this.now);
      return { flat, fits, of: best.of, turns: best.turns };
    });
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) this.link(out[i]!, out[j]!);
    // A look or two that never came back was a mistake.
    this.known = this.known.filter((k) => k.looks > 2 || this.now - k.last < 40);
    return out;
  }
  private link(p: Spotted, q: Spotted): void {
    if (!p.of || !q.of || p.of === q.of) return;
    const [P, Q] = [p, q].map((s) => ENDS.map(([a, b]) => [at(s.flat.map, ...a), at(s.flat.map, ...b)] as const));
    const size = Math.hypot(P![0]![0][0] - P![0]![1][0], P![0]![0][1] - P![0]![1][1]);
    let best = { gap: 0.16, e: -1, f: -1 };
    P!.forEach(([a, b], e) => Q!.forEach(([c, d], f) => {
      // Both run clockwise, so where they meet one runs the other way.
      const gap = Math.max(Math.hypot(a[0] - d[0], a[1] - d[1]), Math.hypot(b[0] - c[0], b[1] - c[1])) / size;
      if (gap < best.gap) best = { gap, e, f };
    }));
    if (best.e < 0) return;
    const [edgeA, edgeB] = [(best.e + p.turns) % 4, (best.f + q.turns) % 4];
    this.meet(p.of, edgeA, q.of, edgeB);
  }
  /** Sides seen often enough to be real, most seen first. */
  /** Only glimpsed on the way past, but plainly, and joined to another side: nothing in the room is. */
  private plain(k: Known): boolean { return k.looks > 1 && k.sure > 0.7 && this.links.some((l) => l.a === k || l.b === k); }
  sides(): Known[] { return this.known.filter((k) => (k.looks >= 4 || this.plain(k)) && k.weight[4]).sort((a, b) => strength(b) - strength(a)); }
  reset(): void { this.known = []; this.links = []; this.slots.clear(); }
}
const strength = (k: Known) => Math.min(k.looks, 40) * (0.4 + 0.6 * k.sure);
/** Each edge's ends, going clockwise. */
const ENDS: [[number, number], [number, number]][] = [[[-1.5, -1.5], [1.5, -1.5]], [[1.5, -1.5], [1.5, 1.5]], [[1.5, 1.5], [-1.5, 1.5]], [[-1.5, 1.5], [-1.5, -1.5]]];

const best = (fits: number[]) => fits.indexOf(Math.min(...fits));
/** How far a look is from what's remembered of a side, or nothing if it can't be the same one. */
function differ(k: Known, f: Flat, fits: Fits, turns: number, followed = false): number | undefined {
  const from = QUARTERS[turns]!;
  let [sum, n, bad] = [0, 0, 0];
  for (let i = 0; i < 9; i++) {
    const j = from[i]!;
    if (f.clear[j]! < 0.5 || k.weight[i]! < 0.25) continue;
    const mine = k.mean(i);
    const [a, b] = [best(mine), best(fits[j]!)];
    // They only disagree as much as the less sure of the two insists.
    const d = a === b ? 0 : Math.min(600, mine[b]! + 20, fits[j]![a]! + 20);
    if (i === 4 && d > 250 && !followed) return undefined;
    if (d > 250) bad++;
    sum += d; n++;
  }
  // Followed here from the last look, it only has to be not plainly another.
  if (followed) return bad > Math.max(1, n * 0.34) ? undefined : sum;
  if (n < 4 || bad > (n > 6 ? 1 : 0) || sum / n > 110) return undefined;
  return sum / n - n * 8;
}
/** The edge of a side that's towards another, clockwise from the top as it's remembered. */
function edgeTo(across: V3, on: number, to: number): number {
  const [n, m] = [OUTS[on]!, OUTS[to]!].map(([a, s]) => { const v: V3 = [0, 0, 0]; v[a] = s; return v; }) as [V3, V3];
  const down = cross(times(n, -1), across);
  return [times(down, -1), across, down, times(across, -1)].findIndex((v) => dot(v, m) > 0.5);
}
/** Whether two remembered sides are one, turned this far: every square but perhaps the middle, on a side with some variety. */
function twins(a: Known, b: Known, turns: number): boolean {
  const kinds = new Set<number>();
  let same = 0;
  for (let i = 0; i < 9; i++) {
    if (i === 4) continue;
    const j = QUARTERS[turns]![i]!;
    if (a.weight[i]! < 0.5 || b.weight[j]! < 0.5) continue;
    const [p, q] = [best(a.mean(i)), best(b.mean(j))];
    if (p !== q && a.mean(i)[q]! > 90 && b.mean(j)[p]! > 90) return false;
    same++; kinds.add(p);
  }
  return same > 6 && kinds.size > 2;
}
/** A place in the picture, and how big a square is there. */
export interface Place { x: number; y: number; size: number }
export const spotOf = (m: number[]): Place => ({ x: m[2]!, y: m[5]!, size: Math.sqrt(Math.abs(m[0]! * m[4]! - m[1]! * m[3]!)) });
export const alike = (a: Place, b: Place): boolean => Math.hypot(a.x - b.x, a.y - b.y) < a.size * 0.3 && Math.abs(b.size / a.size - 1) < 0.15;
export type { Vec };
