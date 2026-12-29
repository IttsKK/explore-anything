import type { Vec } from "../model/cube.ts";
import type { Picture } from "./picture.ts";
import type { Tile } from "./tiles.ts";
import { Frame } from "./frame.ts";

type Spot = [number, number];
/** Takes a place on a side (squares from its middle: x right, y down) to the picture, in pixels. */
export type Map3 = number[];

/** One side of the cube as it's seen, however it's tilted and whatever covers part of it. */
export interface Flat {
  map: Map3;
  /** Average colour of each square, left to right, top to bottom as it's seen. */
  colours: Vec[];
  /** How plainly each one shows, 0 to 1: a square found by its outline is 1, one that's only an even patch less, a covered one 0. */
  clear: number[];
  /** How many of the nine were found by their outline. */
  found: number;
}

export function at(m: Map3, x: number, y: number): Spot {
  const w = m[6]! * x + m[7]! * y + 1;
  return [(m[0]! * x + m[1]! * y + m[2]!) / w, (m[3]! * x + m[4]! * y + m[5]!) / w];
}

/** The best map through these pairs. Leans towards no perspective, so a few squares can't bend it wildly. */
function fit(pairs: [Spot, Spot][], step: number): Map3 | undefined {
  const n = 8;
  const A = Array.from({ length: n }, () => new Float64Array(n + 1));
  const add = (row: number[], v: number, k = 1) => { for (let i = 0; i < n; i++) { if (!row[i]) continue; for (let j = 0; j < n; j++) A[i]![j]! += k * row[i]! * row[j]!; A[i]![n]! += k * row[i]! * v; } };
  for (const [[x, y], [u, v]] of pairs) {
    add([x, y, 1, 0, 0, 0, -u * x, -u * y], u);
    add([0, 0, 0, x, y, 1, -v * x, -v * y], v);
  }
  const lean = (step * 6) ** 2 * 1.5;
  A[6]![6]! += lean; A[7]![7]! += lean;
  for (let i = 0; i < n; i++) {
    let top = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r]![i]!) > Math.abs(A[top]![i]!)) top = r;
    if (Math.abs(A[top]![i]!) < 1e-9) return undefined;
    [A[i], A[top]] = [A[top]!, A[i]!];
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r]![i]! / A[i]![i]!; if (f) for (let c = i; c <= n; c++) A[r]![c]! -= f * A[i]![c]!; }
  }
  return A.map((r, i) => r[n]! / r[i]!);
}

const cross = (a: Spot, b: Spot) => a[0] * b[1] - a[1] * b[0];
/** v as so many a and so many b. */
const inTerms = (v: Spot, a: Spot, b: Spot): Spot => { const d = cross(a, b); return [cross(v, b) / d, cross(a, v) / d]; };

/** A patch that could sit in this grid here: about the right size, its edges along the grid's. */
export function sits(t: Tile, A: Spot, B: Spot): boolean {
  const [p, q] = [inTerms(t.a, A, B), inTerms(t.b, A, B)];
  const [u, v] = Math.abs(p[0]) > Math.abs(p[1]) ? [p, q] : [q, p];
  return Math.abs(u[0]) > 0.5 && Math.abs(u[0]) < 1.12 && Math.abs(v[1]) > 0.5 && Math.abs(v[1]) < 1.12 && Math.abs(u[1]) < 0.3 && Math.abs(v[0]) < 0.3;
}

/** Every whole side among these patches. */
export function sidesIn(pic: Picture, tiles: Tile[], scale: number): Flat[] {
  const out: (Flat & { used: Tile[]; score: number })[] = [];
  const taken = new Set<Tile>();
  const frame = new Frame(pic, scale);
  for (const seed of tiles) {
    if (seed.part || taken.has(seed)) continue;
    const best = grow(tiles, seed, frame);
    if (!best) continue;
    const m = scaled(best.map, scale);
    const seen = read(pic, m, best.cells, frame.solid(best.map));
    const flat = { map: m, ...seen, found: seen.clear.filter((c) => c >= 0.5).length };
    if (!real(flat)) continue;
    for (const t of best.used) taken.add(t);
    out.push({ ...flat, used: best.used, score: best.score });
  }
  out.sort((a, b) => b.score - a.score);
  // Two takes on the same side: the better one stays.
  const kept: typeof out = [];
  for (const f of out) if (!kept.some((k) => overlap(k.map, f.map))) kept.push(f);
  return kept.map(({ used: _u, score: _s, ...f }) => f);
}
const scaled = (m: Map3, s: number): Map3 => m.map((v, i) => (i < 6 ? v * s : v));
const inside = (m: Map3, [x, y]: Spot): boolean => {
  const c = ([[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]] as const).map(([u, v]) => at(m, u, v));
  return c.every((p, i) => { const q = c[(i + 1) % 4]!; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) > 0; });
};
function overlap(a: Map3, b: Map3): boolean {
  let n = 0;
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) { if (inside(a, at(b, x, y))) n++; if (inside(b, at(a, x, y))) n++; }
  return n >= 3;
}

interface Grid { map: Map3; cells: Map<number, Tile>; used: Tile[]; score: number }
const REACH = 3;
/** Spreads out from one patch, over every patch that sits where the grid says one should. */
function grow(tiles: Tile[], seed: Tile, frame: Frame): Grid | undefined {
  const near = tiles.filter((t) => t !== seed && Math.hypot(t.x - seed.x, t.y - seed.y) < 1.7 * Math.max(Math.hypot(...seed.a), Math.hypot(...seed.b)));
  const next = (first: boolean) => near.map((t) => {
    const [u, v] = inTerms([t.x - seed.x, t.y - seed.y], seed.a, seed.b);
    const [on, off] = first ? [u, v] : [v, u];
    return { t, on, off };
  }).filter(({ on, off }) => Math.abs(on) > 0.98 && Math.abs(on) < 1.6 && Math.abs(off) < 0.32).map(({ t, on }): Spot => [(t.x - seed.x) * Math.sign(on), (t.y - seed.y) * Math.sign(on)]).slice(0, 4);
  let best: Grid | undefined;
  for (const A of next(true)) for (const B of next(false)) {
    if (!sits(seed, A, B)) continue;
    const g = settle(tiles, seed, A, B, frame);
    if (g && (!best || g.score > best.score)) best = g;
  }
  return best;
}

function settle(tiles: Tile[], seed: Tile, a: Spot, b: Spot, frame: Frame): Grid | undefined {
  // Read as it's seen: across goes right, then down goes down.
  let [A, B] = [a, b];
  if (cross(A, B) < 0) B = [-B[0], -B[1]];
  const turns = [[A, B], [B, [-A[0], -A[1]]], [[-A[0], -A[1]], [-B[0], -B[1]]], [[-B[0], -B[1]], A]] as [Spot, Spot][];
  [A, B] = turns.sort(([p], [q]) => q[0] / Math.hypot(...q) - p[0] / Math.hypot(...p))[0]!;
  const step = Math.sqrt(cross(A, B));
  if (step < 6) return undefined;
  let map: Map3 = [A[0], B[0], seed.x, A[1], B[1], seed.y, 0, 0];
  let cells = new Map<number, Tile>([[key(0, 0), seed]]);
  for (let round = 0; round < 4; round++) {
    const got = new Map<number, Tile>();
    const gap = new Map<number, number>();
    const reach = Math.min(REACH, round + 1);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      // Only next to one already found: patches further off could be anything.
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([x, y]) => cells.has(key(i + x!, j + y!)))) continue;
      const p = at(map, i, j);
      const [r, d] = [at(map, i + 0.5, j), at(map, i, j + 0.5)];
      const [l, u] = [at(map, i - 0.5, j), at(map, i, j - 0.5)];
      const [ax, by]: [Spot, Spot] = [[r[0] - l[0], r[1] - l[1]], [d[0] - u[0], d[1] - u[1]]];
      if (cross(ax, by) <= 0) continue;
      for (const t of tiles) {
        if (Math.abs(t.x - p[0]) > step || Math.abs(t.y - p[1]) > step) continue;
        const [x, y] = inTerms([t.x - p[0], t.y - p[1]], ax, by);
        const off = Math.hypot(x, y);
        if (off < 0.24 && off < (gap.get(key(i, j)) ?? 1) && sits(t, ax, by)) { gap.set(key(i, j), off); got.set(key(i, j), t); }
      }
    }
    if (got.size < 3) return undefined;
    const to = fit([...got].map(([k, t]) => [un(k), [t.x, t.y]]), step);
    if (!to) return undefined;
    [map, cells] = [to, got];
  }
  // Which three by three of it is the side: the one that holds nearly everything, with every row and column showing.
  const windows: { i: number; j: number; n: number; all: boolean }[] = [];
  for (let i = -REACH + 1; i < REACH; i++) for (let j = -REACH + 1; j < REACH; j++) {
    let n = 0;
    const [rows, columns] = [new Set<number>(), new Set<number>()];
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) if (cells.has(key(i + x, j + y))) { n++; rows.add(y); columns.add(x); }
    if (n > 3 && rows.size > 1 && columns.size > 1) windows.push({ i, j, n, all: rows.size === 3 && columns.size === 3 });
  }
  windows.sort((p, q) => q.n - p.n);
  let w = windows[0];
  if (!w) return undefined;
  if (w.n < 7 || !w.all || (windows[1] && windows[1].n >= w.n - 1)) {
    // Not plain from the patches alone, as when neighbours of one colour run together: the cube's own outline says.
    const most = w.n;
    const ranked = windows.filter((v) => v.n >= most - 2).map((v) => ({ v, fits: frame.fits(map, v.i, v.j, (x, y) => cells.has(key(v.i + x, v.j + y))) })).sort((p, q) => q.fits.score + q.v.n - p.fits.score - p.v.n);
    const [one, two] = ranked;
    if (!one!.fits.whole && (!one!.v.all || one!.v.n < 5)) return undefined;
    if (two && two.fits.score + two.v.n > one!.fits.score + one!.v.n - 1.2) return undefined;
    w = one!.v;
  }
  const mine = new Map<number, Tile>();
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) { const t = cells.get(key(w.i + x, w.j + y)); if (t) mine.set(key(x, y), t); }
  const last = fit([...mine].map(([k, t]) => [un(k), [t.x, t.y]]), step);
  if (!last) return undefined;
  let miss = 0;
  for (const [k, t] of mine) { const [x, y] = un(k); const p = at(last, x, y); miss += Math.hypot(p[0] - t.x, p[1] - t.y) / step; }
  miss /= mine.size;
  if (miss > 0.1) return undefined;
  return { map: last, cells: mine, used: [...mine.values()], score: mine.size - miss * 20 - (cells.size - mine.size) * 0.7 };
}
const key = (i: number, j: number) => (i + 8) * 32 + j + 8;
const un = (k: number): Spot => [((k / 32) | 0) - 8, (k % 32) - 8];

/** A side held at some angle to the camera, not squashed or bent past what that could do. */
function real(f: Flat): boolean {
  const c = ([[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]] as const).map(([x, y]) => at(f.map, x, y));
  const e = c.map((p, i): Spot => { const q = c[(i + 1) % 4]!; return [q[0] - p[0], q[1] - p[1]]; });
  if (e.some((s, i) => cross(s, e[(i + 1) % 4]!) <= 0)) return false;
  const l = e.map((s) => Math.hypot(...s));
  return Math.max(l[0]! / l[2]!, l[2]! / l[0]!, l[1]! / l[3]!, l[3]! / l[1]!) < 1.6 && Math.max(...l) / Math.min(...l) < 3.6;
}

/** A side whose place is known already, from these patches and the picture. */
export function readSide(pic: Picture, map: Map3, cells: Map<number, Tile>, solid: boolean[]): Flat {
  const got = read(pic, map, cells, solid);
  return { map, ...got, found: got.clear.filter((c) => c >= 0.5).length };
}
/** Each square's colour, and how plainly it shows. */
function read(pic: Picture, m: Map3, cells: Map<number, Tile>, solid: boolean[]): { colours: Vec[]; clear: number[] } {
  const colours: Vec[] = [];
  const clear: number[] = [];
  for (const y of [-1, 0, 1]) for (const x of [-1, 0, 1]) {
    let got: Vec[] = [];
    const rim: Vec[] = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const [px, py] = at(m, x + i * 0.1, y + j * 0.1).map(Math.round) as Spot;
      if (px < 0 || py < 0 || px >= pic.width || py >= pic.height) continue;
      const k = (py * pic.width + px) * 4;
      got.push([pic.data[k]!, pic.data[k + 1]!, pic.data[k + 2]!]);
      if (Math.abs(i) === 3 || Math.abs(j) === 3) rim.push(got.at(-1)!);
    }
    if (got.length < 40) { colours.push([0, 0, 0]); clear.push(0); continue; }
    // The middle square often has a maker's name on it: its rim is what colour it is.
    const named = !x && !y && !cells.has(key(0, 0));
    if (named) got = rim;
    const mid = [0, 1, 2].map((c) => got.map((g) => g[c]!).sort((p, q) => p - q)[got.length >> 1]!) as Vec;
    const soft = 300 + 1500 * (Math.max(...mid) / 255) ** 2;
    const even = got.filter((g) => (g[0] - mid[0]) ** 2 + (g[1] - mid[1]) ** 2 + (g[2] - mid[2]) ** 2 < soft).length / got.length;
    colours.push(mid);
    clear.push(cells.has(key(x, y)) ? 0.5 + 0.5 * even : solid[colours.length - 1] ? 0.7 : named && even > 0.75 ? 0.55 : even > 0.86 ? 0.3 : 0);
  }
  return { colours, clear };
}
