import { applyMove, applyMoves, SPOTS, type Cube } from "./cube.ts";
import { touch } from "./explain.ts";
import { say } from "./words.ts";
import { bottomCorners, bottomEdges, cap, middleEdges, name, pieceOf, settled, type Task } from "./task.ts";

/** The turns of one of a stage's three steps, for someone working them out before they're shown. */
export interface Leg {
  /** Which of the stage's steps this is: 0, 1 or 2. */
  step: number;
  moves: string[];
  /** A question that makes them look, when the step itself doesn't. */
  ask: string;
  /** What to look at, when they'd like a nudge but not the turns. */
  hint: string;
}

const height = (cube: Cube, want: string[]) => SPOTS[pieceOf(cube, want)[0]!]!.at[1];
const whiteFaces = (cube: Cube, want: string[]) => SPOTS[pieceOf(cube, want).find((i) => cube[i] === "U")!]!.face;

/** How many of the leading turns belong to the first step, and to the first two. */
function cuts(cube: Cube, moves: string[], task: Task, stage: string): [number, number] {
  const n = moves.length;
  const leading = (letters: string, from = 0) => { let k = from; while (k < n && letters.includes(moves[k]![0]!)) k++; return k; };
  const mine = task.find[0]!;
  if (stage === "White cross") {
    let now = cube;
    let up = 0;
    while (up < n - 1 && !(height(now, mine) === 1 && whiteFaces(now, mine) === "U")) now = applyMove(now, moves[up++]!);
    return [up, n - 1];
  }
  if (stage === "White corners") { const y = leading("xyz"); return [y, leading("U", y)]; }
  if (stage === "First two layers") {
    // The last time the gap opens is when they go in.
    let last = n - 1;
    while (last > 0 && !(moves[last - 1]![0] === moves[n - 1]![0])) last--;
    return [leading("xyz"), Math.max(0, last - 1)];
  }
  return [0, 0];
}

const ASKS: Record<string, (cube: Cube, task: Task) => [ask: string, hint: string][]> = {
  "White cross": (_, { find }) => {
    const c = name(find[0]!.find((x) => x !== "U")!);
    return [
      ["", "Turn the side it's on. If that would move an edge you've finished, turn the top first to make room, or put that edge back straight after."],
      ["", `Look at the ${c} on its side, not at the white.`],
      ["", `It's one side, turned twice: the ${c} one.`],
    ];
  },
  "White corners": () => {
    return [
      ["", "Turn all of it, keeping yellow on top."],
      ["", "The gap is at the bottom, front right. The corner goes to the top, front right."],
      ["Before you start: how many goes will it take?", "Find its white. Facing right: once. Facing up: three goes. Facing you: five."],
    ];
  },
  "First two layers": (cube, { find }) => {
    return [
      ["", "Their gap is then at the front right. Keep yellow on top."],
      ["Which way will they be ready: touching, or apart?", "Touching: side by side, colours matching. Apart: the corner above the gap, white to a side, and the edge across the top."],
      touch(cube, find[0]!, find[1]!)
        ? ["They're touching, so they move as one block.", `Look at the colour on top of them. ${cap(name(cube[22]!))}: open the gap with the right side. ${cap(name(cube[13]!))}: with the front.`]
        : ["They're apart, so opening the gap makes them meet.", "Open the gap with the side white is facing."],
    ];
  },
};

/** A piece's turns cut into the stage's steps, from where the cube is now. None for a stage that's the same turns every time. */
export function legsOf(cube: Cube, moves: string[], task: Task, stage: string): Leg[] {
  const asks = ASKS[stage]?.(cube, task);
  if (!asks || !task.find.length || !moves.length) return [];
  const [a, b] = cuts(cube, moves, task, stage);
  // One that has to be freed from another gap first doesn't go by the three steps, so its turns are given instead.
  if (moves.slice(a).some((m) => "xyz".includes(m[0]!))) return [];
  if (stage === "White corners" && moves.slice(b).join(" ").replace(/R U R' U'( |$)/g, "")) return [];
  const first = (m: string[]) => (m.length > 1 ? ` First: ${say(m[0]!).toLowerCase()}.` : "");
  return [moves.slice(0, a), moves.slice(a, b), moves.slice(b)].flatMap((m, step) => (m.length ? [{ step, moves: m, ask: asks[step]![0], hint: asks[step]![1] + first(m) }] : []));
}

/** How far a stage has got: its pieces home, out of four. Nothing for a stage that isn't done piece by piece. */
export function tally(cube: Cube, stage: string): { done: number; of: number } | undefined {
  const home = (list: number[][]) => list.map((at) => settled(cube, at));
  if (stage === "White cross") return { done: home(bottomEdges).filter(Boolean).length, of: 4 };
  if (stage === "White corners") return { done: home(bottomCorners).filter(Boolean).length, of: 4 };
  if (stage === "Middle layer") return { done: home(middleEdges).filter(Boolean).length, of: 4 };
  if (stage === "First two layers") {
    const beside = (corner: number[]) => middleEdges.find((e) => { const [x, , z] = SPOTS[corner[0]!]!.at; const at = SPOTS[e[0]!]!.at; return at[0] === x && at[2] === z; })!;
    return { done: bottomCorners.filter((c) => settled(cube, c) && settled(cube, beside(c))).length, of: 4 };
  }
  return undefined;
}

const COUNT = ["None", "One", "Two", "Three", "All four"];
const THINGS: Record<string, string> = { "White cross": "white edges", "White corners": "white corners", "Middle layer": "middle edges", "First two layers": "pairs" };
/** Said when a stage starts part done, so nobody thinks it was skipped. */
export function already(cube: Cube, stage: string): string {
  const t = tally(cube, stage);
  return t && t.done && t.done < t.of ? `${COUNT[t.done]} of your four ${THINGS[stage]} ${t.done === 1 ? "is" : "are"} in place already, so there ${t.of - t.done === 1 ? "is one" : `are ${["", "one", "two", "three"][t.of - t.done]}`} to do.` : "";
}
/** The cube after a leg. */
export const afterLeg = (cube: Cube, leg: Leg): Cube => applyMoves(cube, leg.moves);

/** Things to try once the steps are known, one for each piece: what good cubers tell people learning this. */
const TRY: Record<string, string[]> = {
  "White cross": ["Work out the whole way before your first turn.", "Do it without looking at the white side: trust the middles."],
  "White corners": ["Do the four turns as one movement, without stopping.", "Keep your eyes on the corner, not your hands."],
  "Middle layer": ["Say which way it goes before you turn anything."],
  "First two layers": ["Go slowly enough that you never have to stop.", "Count your turns. Fewer beats faster.", "While this pair goes in, look for the next one."],
};
export const tryThis = (stage: string, piece: number): string => { const all = TRY[stage]; return all ? all[Math.max(0, piece) % all.length]! : ""; };
