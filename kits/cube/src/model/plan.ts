import { applyMoves, centres, CORNERS, EDGES, FACES, holdFor, inverse, isSolved, same, SOLVED, type Cube, type Face } from "./cube.ts";
import { learn, type Method } from "./learn.ts";
import { type Part } from "./task.ts";
import { solveStandard } from "./quick.ts";

export type Goal =
  | { kind: "learn"; method?: Method }
  | { kind: "quick" }
  /** Ends on a pattern made from a solved cube. */
  | { kind: "pattern"; name: string; moves: string[] }
  /** Gets the cube ready, then does the technique, which finishes it. */
  | { kind: "technique"; name: string; why: string; parts: Part[]; top: Face; front: Face; from: "ready" | "solved" };

/** Which sticker of a solved cube is at each place, for a cube held white up, green in front. */
function identities(cube: Cube): number[] {
  const out = [...Array(54).keys()];
  for (const pieces of [CORNERS, EDGES]) for (const at of pieces) {
    const now = at.map((i) => cube[i]!);
    const home = pieces.find((p) => p.every((i) => now.includes(SOLVED[i]!)))!;
    at.forEach((i, k) => { out[i] = home.find((h) => SOLVED[h] === now[k])!; });
  }
  return out;
}

/** Face turns that take one cube to another, held as the first one is. Whole-cube turns come after. */
export async function between(from: Cube, to: Cube): Promise<string[]> {
  const [a, b] = [from, to].map((c) => identities(applyMoves(c, holdFor(c, "U", "F")))) as [number[], number[]];
  if (a.join() === b.join()) return [];
  // The cube that needs the same turns to be solved as `from` needs to become `to`.
  const place = new Map(b.map((sticker, i) => [sticker, i]));
  const moves = await solveStandard(a.map((sticker) => SOLVED[place.get(sticker)!]).join(""));
  const middles = centres(from);
  return moves.map((m) => FACES[middles.indexOf(m[0]!)]! + m.slice(1));
}

/** The part that gets a cube to where a technique starts. */
export const GET_READY = "Get your cube ready";

export async function plan(cube: Cube, goal: Goal): Promise<Part[]> {
  if (goal.kind === "learn") return isSolved(cube) ? [] : learn(cube, goal.method);
  if (goal.kind === "quick") {
    const moves = await between(cube, SOLVED);
    return moves.length ? [{ title: "Solve it", why: `${moves.length} turns from here, whatever it looks like on the way.`, moves }] : [];
  }
  if (goal.kind === "pattern") {
    // The pattern as it looks from how they're holding it now.
    const target = applyMoves(applyMoves(SOLVED, holdFor(SOLVED, centres(cube)[0] as Face, centres(cube)[2] as Face)), goal.moves);
    if (same(cube, target)) return [];
    if (isSolved(cube)) return [{ title: goal.name, why: "From a solved cube, these turns make the whole pattern.", moves: goal.moves }];
    const moves = await between(cube, target);
    return [{ title: goal.name, why: `Straight from your cube as it is, in ${moves.length} turns. No need to solve it first.`, moves }];
  }
  const hold = holdFor(cube, goal.top, goal.front);
  const held = applyMoves(cube, hold);
  const moves = goal.parts.flatMap((p) => p.moves);
  const solvedHeld = applyMoves(SOLVED, holdFor(SOLVED, goal.top, goal.front));
  const target = goal.from === "solved" ? solvedHeld : applyMoves(solvedHeld, inverse(moves));
  // Whole-cube turns inside the technique would leave the start held another way: the learner still starts held as asked.
  const setup = await between(held, target);
  const turned = applyMoves(held, setup);
  const settle = holdFor(turned, centres(target)[0] as Face, centres(target)[2] as Face);
  const ready = [...hold, ...setup, ...settle];
  return [
    ...(ready.length ? [{ title: GET_READY, why: `This sets up a cube where ${goal.name} ${goal.from === "solved" ? "is easy to follow: a solved one" : "is all that's left"}.`, moves: ready }] : []),
    ...goal.parts,
  ];
}
