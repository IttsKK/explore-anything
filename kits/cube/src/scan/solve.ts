import { CORNERS, EDGES, FACES, problem, SOLVED, type Cube, type Face, type Vec } from "../model/cube.ts";
import { QUARTERS, type Known, type Link } from "./memory.ts";
import { doubtful, total } from "./evidence.ts";
import { relight } from "./light.ts";
import { bestCube } from "./pieces.ts";

export interface Reading {
  cube: Cube;
  /** Squares that could as well be another colour. */
  unsure: number[];
  /** How far the squares are from the colours they were given, all told. */
  cost: number;
  /** What was seen of each square, upright: how badly each colour fits, and how plainly it showed. */
  squares: number[][];
  clear: number[];
}
export type Put = { reading: Reading } | { ask: "two" } | undefined;

/** Which sides these are, by their middles: every colour once. The most seen are kept where two claim one. */
export function facesOf(sides: Known[], links: Link[] = []): Partial<Record<Face, Known>> {
  const out: Partial<Record<Face, Known>> = {};
  // Six at most, tried every way round so a doubtful red gives way to a plain one.
  const list = sides.slice(0, 9);
  const met = links.filter((l) => l.seen > 2);
  let top = { score: -Infinity, pick: [] as (Known | undefined)[] };
  const walk = (f: number, used: Set<Known>, score: number, pick: (Known | undefined)[]): void => {
    if (f === 6) { if (score > top.score) { score -= clash(pick, met); if (score > top.score) top = { score, pick }; } return; }
    for (const k of list) if (!used.has(k)) { const miss = (k.lit ?? k.fits.map((_, i) => k.mean(i)))[4]![f]!; if (miss < 330) walk(f + 1, new Set([...used, k]), score + 300 * Math.min(1, k.looks / 8) + Math.min(k.looks, 25) * 4 * k.sure - miss, [...pick, k]); }
    walk(f + 1, used, score, [...pick, undefined]);
  };
  walk(0, new Set(), 0, []);
  FACES.forEach((f, i) => { if (top.pick[i]) out[f] = top.pick[i]; });
  return out;
}

/** Sides seen meeting say who's who better than colours do: white can't touch yellow, and round a corner three go one way only. */
export function clash(pick: (Known | undefined)[], met: Link[]): number {
  let n = 0;
  pick.forEach((k, f) => {
    if (!k) return;
    const round = met.flatMap((l) => { const [edge, g] = l.a === k ? [l.edgeA, pick.indexOf(l.b)] : l.b === k ? [l.edgeB, pick.indexOf(l.a)] : [0, -1]; return g < 0 ? [] : [{ edge, g, seen: l.seen }]; });
    if (round.length) n += Math.min(...[0, 1, 2, 3].map((r) => round.reduce((sum, m) => sum + (MEETS[f]![(m.edge + r) % 4]![0] === m.g ? 0 : Math.min(500, m.seen * 60)), 0)));
  });
  return n;
}

/** What each square of a side looks like most, or ? where it hasn't been seen. */
export const nameOf = (k: Known): string => k.weight.map((w, i) => (w < 0.4 ? "?" : FACES[k.like(i)]!)).join("");

/** Side and edge that meet each edge of each side. Edges run clockwise from the top. */
const MIDS = [1, 5, 7, 3];
export const MEETS = FACES.map((_, f) => MIDS.map((mid) => { const other = EDGES.find((e) => e.includes(f * 9 + mid))!.find((i) => i !== f * 9 + mid)!; return [(other / 9) | 0, MIDS.indexOf(other % 9)] as const; }));

/**
 * Six sides into one cube. A side alone doesn't say which way up it goes, so every way is tried: only
 * pieces that exist can sit where sides meet, and sides seen meeting must meet that way. On a mixed-up
 * cube one way fits; when two do, seeing two sides at once settles it.
 */
export function together(sides: Record<Face, Known>, links: Link[]): Put {
  const at = FACES.map((f) => sides[f]);
  const cost = at.map((k) => k.weight.map((_, i) => k.mean(i).map((v) => Math.min(700, v) * Math.max(0.001, k.clear(i)))));
  const met = links.flatMap((l) => { const [f, g] = [at.indexOf(l.a), at.indexOf(l.b)]; return l.seen > 1 && f >= 0 && g >= 0 ? [{ ...l, f, g }] : []; });
  /** For the squares of one place, the cheapest real piece, by how its sides are turned. */
  const table = (pieces: number[][]) => pieces.map((spot) => {
    const homes = pieces.flatMap((home) => home.map((_, t) => home.map((__, k) => FACES.indexOf(SOLVED[home[(k + t) % home.length]!] as Face))));
    const on = spot.map((i) => (i / 9) | 0);
    const out: number[] = [];
    for (let n = 0; n < 4 ** spot.length; n++) {
      const turns = spot.map((_, k) => (n >> (2 * k)) & 3);
      out.push(Math.min(...homes.map((h) => h.reduce((sum, colour, k) => sum + cost[on[k]!]![QUARTERS[turns[k]!]![spot[k]! % 9]!]![colour]!, 0))));
    }
    return { on, out };
  });
  const tables = [...table(CORNERS), ...table(EDGES)];
  const ways: { turns: number[]; cost: number; extra: number }[] = [];
  for (let n = 0; n < 4096; n++) {
    const turns = at.map((_, f) => (n >> (2 * f)) & 3);
    let extra = 0;
    for (const m of met) { const [g, edge] = MEETS[m.f]![(m.edgeA + turns[m.f]!) % 4]!; if (g !== m.g || edge !== (m.edgeB + turns[m.g]!) % 4) extra += 120 * Math.min(6, m.seen); }
    ways.push({ turns, extra, cost: extra + tables.reduce((sum, { on, out }) => sum + out[on.reduce((k, f, i) => k + (turns[f]! << (2 * i)), 0)]!, 0) });
  }
  const found: { cube: Cube; cost: number; extra: number; turns: number[]; squares: number[][] }[] = [];
  for (const w of ways.sort((a, b) => a.cost - b.cost).slice(0, 6)) {
    const squares = at.flatMap((_, f) => QUARTERS[w.turns[f]!]!.map((k) => cost[f]![k]!));
    FACES.forEach((_, f) => { squares[f * 9 + 4] = FACES.map((__, k) => (k === f ? 0 : 1e6)); });
    const cube = bestCube(squares);
    if (!problem(cube) && !found.some((x) => x.cube === cube)) found.push({ cube, extra: w.extra, cost: w.extra + total(cube, squares), turns: w.turns, squares });
  }
  const [first, second] = found.sort((a, b) => a.cost - b.cost);
  if (!first) return undefined;
  if (second && second.cost < first.cost + 180 && [...first.cube].filter((c, i) => c !== second.cube[i]).length > 6) return { ask: "two" };
  const { cube, squares, turns } = first;
  const clear = at.flatMap((k, f) => QUARTERS[turns[f]!]!.map((i) => k.clear(i)));
  const seen = at.flatMap((k, f) => QUARTERS[turns[f]!]!.map((i) => k.colour(i)));
  let now = cube;
  for (let round = 0; round < 3; round++) {
    const lit = again(now, seen, squares, clear);
    const next = bestCube(lit);
    if (next === now) return problem(now) ? undefined : { reading: { cube: now, unsure: doubtful(now, lit, clear), cost: first.extra + total(now, lit), squares: lit, clear } };
    now = next;
  }
  return { reading: { cube, unsure: doubtful(cube, squares, clear), cost: first.cost, squares, clear } };
}

/**
 * How badly each colour fits each square, judged by the cube itself once there's a likely answer: each side in the
 * light that explains it best, and each square beside the others of a colour, itself left out so it can't speak for itself.
 */
function again(cube: Cube, seen: (Vec | undefined)[], first: number[][], clear: number[]): number[][] {
  const is = [...cube].map((c) => FACES.indexOf(c as Face));
  const lit = FACES.flatMap((_, f) => relight(seen.slice(f * 9, f * 9 + 9), is.slice(f * 9, f * 9 + 9)));
  return lit.map((row, i) => {
    if (i % 9 === 4) return first[i]!;
    const mine = seen[i];
    if (!mine) return row.map(() => 0);
    const like = FACES.map((_, k) => {
      const kin = seen.filter((c, j) => c && j !== i && is[j] === k) as Vec[];
      return kin.length ? Math.min(MOST, [0.5, 1, 1].reduce((n, w, c) => n + w * (mine[c]! - kin.reduce((m, v) => m + v[c]!, 0) / kin.length) ** 2, 0)) : MOST;
    });
    const least = Math.min(...like);
    return row.map((v, k) => Math.min(MOST, v + like[k]! - least) * Math.max(0.001, clear[i]!));
  });
}
const MOST = 700;
