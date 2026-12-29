import { lookAt } from "../model/explain.ts";
import { applyMoves, COLOUR, FACES, holdFor, inverse, parseMoves, problem, SOLVED, SPOTS, type Cube, type Face } from "../model/cube.ts";
import { settled, pieceOf, topEdges, type Part, type Task } from "../model/task.ts";
import { PATTERNS, TECHNIQUES } from "../model/library.ts";
import { plan, type Goal } from "../model/plan.ts";
import type { GuideState } from "./spec.ts";

const faceOf = (name: string) => FACES.find((f) => COLOUR[f] === name)!;
export const partsOf = (s: GuideState): Part[] => (s.parts ?? []).map((p) => ({ title: p.title, why: p.why, moves: parseMoves(p.moves) }));

export function goalOf(s: GuideState): Goal | undefined {
  if (s.goal === "learn") return { kind: "learn", method: s.method };
  if (s.goal === "solve") return { kind: "quick" };
  if (s.goal === "pattern") {
    const p = s.pattern ? PATTERNS[s.pattern]! : { name: s.name ?? "Your pattern", moves: s.moves! };
    return { kind: "pattern", name: p.name, moves: parseMoves(p.moves) };
  }
  if (s.goal === "technique") {
    const t = s.technique ? TECHNIQUES[s.technique]! : undefined;
    const name = s.name ?? t?.name ?? "this";
    const parts = s.parts?.length ? partsOf(s) : [{ title: name, why: t!.why, moves: parseMoves(t!.moves) }];
    return { kind: "technique", name, why: s.why ?? t?.why ?? "", parts, top: faceOf(s.top), front: faceOf(s.front), from: s.from };
  }
  return undefined;
}

/** How the learner should be holding it when the plan begins. */
export function holdOf(s: GuideState): { top: Face; front: Face } {
  if (s.goal === "learn") return { top: "D", front: "F" };
  if (s.goal === "technique") return { top: faceOf(s.top), front: faceOf(s.front) };
  return { top: "U", front: "F" };
}
export const holding = (cube: Cube, { top, front }: { top: Face; front: Face }): Cube => applyMoves(cube, holdFor(cube, top, front));

export function scramble(): string[] {
  const out: string[] = [];
  const axis = (m: string) => "RLUDFB".indexOf(m[0]!) >> 1;
  while (out.length < 20) {
    const m = "RLUDFB"[(Math.random() * 6) | 0]! + ["", "'", "2"][(Math.random() * 3) | 0]!;
    const [a, b] = [out.at(-1), out.at(-2)];
    if (a && (a[0] === m[0] || (b && axis(a) === axis(m) && axis(b) === axis(m)))) continue;
    out.push(m);
  }
  return out;
}

/** Names the plan a state asks for. A step that asks for another one starts fresh, whatever was done on the last. */
export const planOf = (s: GuideState): string => JSON.stringify([s.goal, s.start, s.pattern, s.technique, s.moves, s.name, s.parts, s.from, s.top, s.front, s.method]);
/** The learner's own place in this plan, if they have one. */
export const placeOf = (s: GuideState): { cube: Cube; at: number } => (s.of === planOf(s) ? { cube: s.cube, at: s.at } : { cube: "", at: 0 });

/** The start the lesson itself gives, when it needs nothing from the learner. */
export function givenStart(s: GuideState): Cube | undefined {
  const { cube } = placeOf(s);
  if (cube && !problem(cube)) return cube;
  if (s.start === "mine") return undefined;
  // A solved cube has nothing for the technique to finish, so the lesson's one starts at the spot where it does.
  const goal = s.start === "solved" && s.goal === "technique" && s.from === "ready" ? goalOf(s) : undefined;
  if (goal?.kind === "technique") return applyMoves(holding(SOLVED, holdOf(s)), inverse(goal.parts.flatMap((p) => p.moves)));
  const from = s.start === "solved" ? [] : s.start === "scrambled" ? undefined : parseMoves(s.start);
  return from && holding(applyMoves(SOLVED, from), holdOf(s));
}

/** Every turn from this cube to the goal, in parts. */
export async function planFor(s: GuideState, cube: Cube): Promise<Part[]> {
  const goal = goalOf(s);
  return goal ? plan(cube, goal) : s.goal === "moves" ? partsOf(s) : [];
}

interface Way { cube: Cube; parts: Part[] }
/** How many turns in this task is over. */
export function endOf({ parts }: Way, task: Task): number {
  const last = parts.reduce((n, p, i) => (p.task === task ? i : n), parts.length - 1);
  return parts.slice(0, last + 1).reduce((n, p) => n + p.moves.length, 0);
}
/** What the cube looks like once this task is done, with only what matters by then in colour. */
export function aimOf(way: Way, task: Task): Cube {
  const cube = holding(applyMoves(way.cube, way.parts.flatMap((p) => p.moves).slice(0, endOf(way, task))), { top: "D", front: "F" });
  const show = new Set(task.home.map((want) => pieceOf(cube, want)).filter((at) => settled(cube, at)).flat());
  if (task.also === "cross") for (const at of topEdges) for (const i of at) if (SPOTS[i]!.face === "U") show.add(i);
  return [...cube].map((c, i) => (i % 9 === 4 || show.has(i) || task.also === "placed" ? c : "?")).join("");
}
/** Everything it's about ends up underneath, so that's where to look. */
export const isLow = (task: Task): boolean => !task.also && task.home.every((want) => want.includes("U"));

/** How to show what a task ends up like: from the sides its piece is on, held the way its steps say. */
export function facing(cube: Cube, task: Task | undefined): ["home" | "under", number] {
  if (!task) return ["home", 0];
  const [piece] = task.find;
  return [isLow(task) ? "under" : "home", piece ? lookAt(pieceOf(cube, piece)).round : 0];
}
