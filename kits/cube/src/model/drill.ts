import { applyMoves, FACES, holdFor, inverse, isSolved, parseMoves, SOLVED, SPOTS, tidy, type Cube } from "./cube.ts";
import { others } from "./explain.ts";
import { TECHNIQUES } from "./library.ts";
import { pairCases } from "./pairs.ts";
import { bottomCorners, bottomEdges, homeOf, middleEdges, pieceOf, settled, slotCorner, slotEdge, topEdges, TOP } from "./task.ts";

/** One thing to practise: a few turns set it up from a cube that's done, and a few put it right. */
export interface Case {
  id: string;
  /** What sort it is, as an agent asks for it and as the learner reads it. */
  sort: string;
  name: string;
  tip: string;
  setup: string[];
  solve: string[];
  /** Pieces it's about, by their colours. */
  find: string[][];
}

/** Held as every stage is: yellow up, green in front. */
export const HOME = applyMoves(SOLVED, holdFor(SOLVED, "D", "F"));

export const F2L: Record<string, { name: string; tip: string }> = {
  ready: { name: "Ready to go in", tip: "They need nothing but the gap opened: bring them over it, and close it with both inside." },
  clash: { name: "Touching, colours clash", tip: "They're stuck together the wrong way. Open the gap to take one of them away from the other, then bring them back matching." },
  apart: { name: "Apart on top", tip: "Park the corner in the open gap, turn the top to bring the edge where you want it, then bring the corner back up to meet it." },
  whiteUp: { name: "White facing up", tip: "It can't go in with white on top. Opening the gap tips it over, so white ends up on a side." },
  cornerIn: { name: "Corner in, edge on top", tip: "The corner is in the gap already. Line the edge up first, then lift the corner out to meet it." },
  edgeIn: { name: "Edge in, corner on top", tip: "The edge is in the gap already. Open it with the corner beside it, so they come out together." },
  bothIn: { name: "Both in, but wrong", tip: "Take them out first. Then it's one of the cases on top." },
};
export const SHAPES: Record<string, { name: string; tip: string }> = {
  line: { name: "A line", tip: "Hold it left to right, then do the six turns once." },
  corner: { name: "An L", tip: "Hold it pointing to the back and the left. The six turns make a line." },
  dot: { name: "Just the middle", tip: "Do the six turns from any side. You get an L or a line to carry on from." },
};
export const TOPICS = ["f2l", "cross", "yellowCross", ...Object.keys(TECHNIQUES)] as [string, ...string[]];

const flat = (m: string[][]) => tidy(m.flat());
const high = (at: number[]) => SPOTS[at[0]!]!.at[1] === 1;
export const pairOf = (): string[][] => [slotCorner(), slotEdge()].map((at) => homeOf(HOME, at));

function sortOf(cube: Cube, turns: number): string {
  const [corner, edge] = pairOf().map((want) => pieceOf(cube, want)) as [number[], number[]];
  if (!high(corner)) return high(edge) ? "cornerIn" : "bothIn";
  if (!high(edge)) return "edgeIn";
  if (turns <= 4) return "ready";
  if (corner.some((i) => cube[i] === "U" && SPOTS[i]!.face === "U")) return "whiteUp";
  const [c, e] = [SPOTS[corner[0]!]!.at, SPOTS[edge[0]!]!.at];
  return c.reduce((n, v, k) => n + Math.abs(v - e[k]!), 0) === 1 ? "clash" : "apart";
}

let pairsMade: Case[] | undefined;
/** Every way a corner and its edge can be, for the gap at the front right: the 41 F2L cases. */
export function f2lCases(): Case[] {
  return (pairsMade ??= pairCases(HOME).map(({ setup, solve }, i) => {
    const [out, back] = [flat(setup), flat(solve)];
    const sort = sortOf(applyMoves(HOME, out), back.length);
    return { id: `f2l:${i}`, sort, ...F2L[sort]!, setup: out, solve: back, find: pairOf() };
  }));
}

const SIX = parseMoves("F R U R' U' F'");
const yellowUp = (c: Cube) => topEdges.map((at) => at.find((i) => SPOTS[i]!.face === "U")!).filter((i) => c[i] === "D");
export function shapeOf(c: Cube): string {
  const up = yellowUp(c);
  if (up.length < 2) return "dot";
  const [a, b] = [SPOTS[up[0]!]!.at, SPOTS[up[1]!]!.at];
  return a[0] === -b[0]! && a[2] === -b[2]! ? "line" : "corner";
}
let shapesMade: Case[] | undefined;
export function shapeCases(): Case[] {
  if (shapesMade) return shapesMade;
  const crossed = (c: Cube) => yellowUp(c).length === 4;
  const out = new Map<string, Case>();
  const wide = parseMoves("f R U R' U' f'");
  const ways = [inverse(SIX), inverse(wide), wide, [...inverse(wide), ...inverse(SIX)], [...wide, ...SIX]];
  for (const way of ways) for (const u of TOP) {
    const setup = tidy([...way, ...u]);
    const from = applyMoves(HOME, setup);
    const sort = shapeOf(from);
    if (crossed(from) || out.has(sort)) continue;
    // The six turns, with the top turned between so the shape is held right each time.
    for (const a of TOP) for (const b of TOP) for (const runs of [[a], [a, b], [[], a, b]]) {
      const solve = tidy(runs.flatMap((r) => [...r, ...SIX]));
      const best = out.get(sort);
      if (crossed(applyMoves(from, solve)) && (!best || solve.length < best.solve.length)) out.set(sort, { id: `yellowCross:${sort}`, sort, ...SHAPES[sort]!, setup, solve, find: [] });
    }
  }
  return (shapesMade = [...out.values()]);
}

/** Small and repeatable, so a lesson opened again asks the same things. */
export function dice(seed: number): (n: number) => number {
  let a = seed | 0;
  return (n) => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
}
/** A white cross a few turns from done. */
function crossCase(far: number, seed: number): Case {
  const roll = dice(seed);
  const setup: string[] = [];
  while (setup.length < far) {
    const m = "FRBL"[roll(4)]! + ["", "'", "2"][roll(3)]!;
    if (setup.at(-1)?.[0] !== m[0] && !(setup.length > 1 && setup.at(-2)![0] === m[0])) setup.push(m);
  }
  return { id: `cross:${far}:${seed}`, sort: "cross", name: `White cross, ${far} turns away`, tip: "Find one white edge that isn't home. Which middle matches its other colour? Plan its way there before you turn anything.", setup, solve: inverse(setup), find: bottomEdges.map((at) => homeOf(HOME, at)) };
}

export interface Ask { topic: string; cases: string[]; moves?: string | undefined; name?: string | undefined; why?: string | undefined; seed: number; redo: string[] }
export interface Got { id: string; name: string; how: "together" | "own" | "hint" | "shown" | "missed"; secs: number }

const madeOnce = (id: string, name: string, why: string, moves: string): Case => ({ id, sort: id, name, tip: why, setup: inverse(parseMoves(moves)), solve: parseMoves(moves), find: [] });
export function caseById(id: string, ask: Ask): Case {
  const [topic, a, b] = id.split(":");
  if (topic === "f2l") return f2lCases()[Number(a)]!;
  if (topic === "yellowCross") return shapeCases().find((c) => c.id === id)!;
  if (topic === "cross") return crossCase(Number(a), Number(b));
  if (topic === "own") return madeOnce("own", ask.name ?? "This one", ask.why ?? "", ask.moves!);
  const t = TECHNIQUES[topic!]!;
  return madeOnce(topic!, t.name, t.why, t.moves);
}
/** What to ask in this round. One they had to be shown comes back two rounds later. */
export function caseFor(ask: Ask, round: number, got: readonly Got[]): Case {
  const back = got[round - 2];
  if (round > 2 && back && (back.how === "shown" || back.how === "missed")) return caseById(back.id, ask);
  if (ask.redo.length) return caseById(ask.redo[round % ask.redo.length]!, ask);
  if (ask.moves) return caseById("own", ask);
  if (ask.topic === "cross") return crossCase(Math.min(6, 2 + (round >> 1)), ask.seed + round * 101);
  const all = ask.topic === "f2l" ? f2lCases() : ask.topic === "yellowCross" ? shapeCases() : undefined;
  if (!all) return caseById(ask.topic, ask);
  const sorts = ask.cases.length ? ask.cases : [...new Set(all.map((c) => c.sort))];
  const pool = all.filter((c) => c.sort === sorts[round % sorts.length]);
  const fresh = pool.filter((c) => !got.some((g) => g.id === c.id));
  const from = fresh.length ? fresh : pool;
  return from[dice(ask.seed + round * 101)(from.length)]!;
}
/** Whether it's been put right, however they did it. */
export function finished(cube: Cube, c: Case): boolean {
  const held = applyMoves(cube, holdFor(cube, "D", "F"));
  const home = (ats: number[][]) => ats.every((at) => settled(held, at));
  if (c.id.startsWith("f2l")) return home([...bottomEdges, ...bottomCorners, ...middleEdges]);
  if (c.id.startsWith("cross")) return home(bottomEdges);
  if (c.id.startsWith("yellowCross")) return home([...bottomEdges, ...bottomCorners, ...middleEdges]) && yellowUp(held).length === 4;
  return isSolved(cube);
}
/** On a real cube the top is however the last go left it, so only what matters has a colour. */
export function matters(cube: Cube, c: Case): Cube {
  if (!/^(f2l|cross|yellowCross)/.test(c.id)) return cube;
  const low = [...bottomEdges, ...(c.sort === "cross" ? [] : [...bottomCorners, ...middleEdges])].map((at) => homeOf(HOME, at));
  const keep = new Set(low.flatMap((want) => pieceOf(cube, want)));
  if (c.id.startsWith("yellowCross")) for (const at of topEdges) keep.add(at.find((i) => SPOTS[i]!.face === "U")!);
  return [...cube].map((x, i) => (i % 9 === 4 || keep.has(i) ? x : "?")).join("");
}

/** A mixed top two layers over a finished cross, and a corner on show to find the partner of. */
export function spotting(seed: number): { cube: Cube; corner: string[]; edge: string[] } {
  const roll = dice(seed);
  let cube = HOME;
  for (let i = 0; i < 14; i++) cube = applyMoves(cube, parseMoves(["R U R'", "F' U' F", "L' U L", "B U2 B'", "R U' R'", "L' U' L", "F' U F", "B U' B'"][roll(8)]! + ["", " U", " U'"][roll(3)]!));
  const seen = (at: number[]) => at.some((i) => i < 27);
  const pairs = middleEdges.map((at) => { const edge = homeOf(HOME, at); return { edge, corner: ["U", ...edge] }; });
  const open = pairs.filter((p) => seen(pieceOf(cube, p.corner)) && high(pieceOf(cube, p.corner)) && !settled(cube, pieceOf(cube, p.edge)));
  if (!open.length) return spotting(seed + 1);
  const pick = open[roll(open.length)]!;
  return { cube, corner: pick.corner, edge: pick.edge };
}
export const pairName = (want: string[]) => others(want);

const LETTER: Record<string, string> = { white: "U", red: "R", green: "F", yellow: "D", orange: "L", blue: "B" };
/** "white green orange" as the piece with those colours; one colour is that whole side's middle. */
export function pieceNamed(text: string): string[] | undefined {
  const want = text.toLowerCase().split(/[\s,-]+|\band\b/).filter(Boolean).map((w) => LETTER[w]!);
  if (want.some((w) => !w) || want.length < 1 || want.length > 3 || new Set(want).size !== want.length) return undefined;
  if (want.length === 1) return want;
  try { return pieceOf(HOME, want) ? want : undefined; } catch { return undefined; }
}
export const spotsNamed = (cube: Cube, text: string): number[] => {
  const want = pieceNamed(text)!;
  return want.length === 1 ? [FACES.map((_, f) => f * 9 + 4).find((i) => cube[i] === want[0])!] : pieceOf(cube, want);
};
