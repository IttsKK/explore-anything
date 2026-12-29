import { applyMove, EDGES, SPOTS, type Cube, type Face } from "./cube.ts";
import { homeOf, name, pieceOf, settled, type Task } from "./task.ts";

const HOW_HIGH = ["on the bottom", "in the middle layer", "on top"];
/** Where a piece is on the cube as it's held: "on top, at the back left". */
export function whereIs(cube: Cube, want: string[]): string {
  const [x, y, z] = SPOTS[pieceOf(cube, want)[0]!]!.at;
  return `${HOW_HIGH[y + 1]}, ${z || !x ? "at the " : "on the "}${[z > 0 ? "front" : z < 0 ? "back" : "", x > 0 ? "right" : x < 0 ? "left" : ""].filter(Boolean).join(" ")}`;
}
/** How to turn the picture so every square of a piece shows. Quarter turns bring another side to the front. */
export function lookAt(spots: number[]): { under: boolean; round: number } {
  const sides = spots.map((i) => SPOTS[i]!.face).filter((f) => f !== "U" && f !== "D");
  const shows: [number, Face, Face][] = [[0, "F", "R"], [-1, "R", "B"], [1, "L", "F"], [2, "B", "L"]];
  return { under: spots.some((i) => SPOTS[i]!.face === "D"), round: shows.find(([, a, b]) => sides.every((f) => f === a || f === b))![0] };
}

/** What the next turn does for the piece being put in, on this very cube. Nothing for stages whose turns only make sense together. */
export function explain(cube: Cube, move: string, task: Task, stage: number | undefined): string | undefined {
  const mine = task.find[0];
  if (task.find.length === 2) return pair(cube, move, task);
  if (task.find.length !== 1 || !mine?.includes("U")) return undefined;
  if ("xyz".includes(move[0]!)) return "Turn all of it, so the gap this corner goes in is at the front right.";
  const next = applyMove(cube, move);
  const [from, to] = [pieceOf(cube, mine), pieceOf(next, mine)];
  const height = (at: number[]) => SPOTS[at[0]!]!.at[1];
  const moved = from.join() !== to.join() || from.some((i) => cube[i] !== next[i]);
  const home = settled(next, to) && height(to) === -1;
  if (stage === 1) return cross(cube, next, mine, task, { moved, home, was: height(from), is: height(to), to });
  if (stage === 2) return corner(cube, next, mine, move, { moved, home, was: height(from), is: height(to) });
  return undefined;
}

interface Went { moved: boolean; home: boolean; was: number; is: number }
function cross(cube: Cube, next: Cube, mine: string[], task: Task, { moved, home, was, is, to }: Went & { to: number[] }): string {
  const colour = name(mine.find((c) => c !== "U")!);
  const kept = task.home.filter((h) => h.join() !== mine.join());
  const out = (c: Cube) => kept.filter((h) => !settled(c, pieceOf(c, h))).length;
  const [before, after] = [out(cube), out(next)];
  if (home && after) return `This puts it in its place. The ${after === 1 ? "edge" : "edges"} you moved ${after === 1 ? "goes" : "go"} back next.`;
  if (home && moved) return `This puts white underneath, with its ${colour} side touching the ${colour} middle.${before ? " The rest of your cross comes back with it." : ""}`;
  if (before && !after) return home ? "This puts the rest of your cross back." : "This puts the rest of your cross back where it was.";
  const lifts = after > before ? " It moves part of your cross, but that comes back." : "";
  if (!moved) return after > before ? "This moves part of your cross out of the way for a moment. It comes back." : "This gets the bottom ready for it.";
  const side = to.find((i) => next[i] !== "U")!;
  if (is === 1 && SPOTS[side]!.face !== "U" && homeOf(next, [side])[0] === next[side]) return `This lines its ${colour} side up with the ${colour} middle, with white on top.${lifts}`;
  if (is === 1) return `${was < 1 ? "This brings it up to the top." : "This takes it round the top."}${lifts}`;
  if (is === 0) return `This takes it to the side, in the middle layer.${lifts}`;
  return `${was === -1 ? "This moves it along the bottom." : "This puts it on the bottom, but not in its own place yet."}${lifts}`;
}

const AT = (x: number, y: number, z: number) => [x, y, z].join();
function corner(cube: Cube, next: Cube, mine: string[], move: string, { moved, home, was, is }: Went): string {
  const spot = (c: Cube) => SPOTS[pieceOf(c, mine)[0]!]!.at.join();
  const to = spot(next);
  if (home && moved) return "The right side takes it down, the right way up.";
  if (move[0] === "R") {
    if (was === -1 && is === 1) return "The right side lifts the corner back out.";
    if (is === -1) return "It goes down with the right side, but it's twisted. The same turns again will twist it round.";
    return move === "R" ? "The right side goes up and brings the gap to the top." : "The right side goes back down.";
  }
  if (!moved) return "The top goes back. The corner stays where it is.";
  // With the right side up, the edge that belongs under it is up too.
  const open = !settled(cube, EDGES.find((at) => SPOTS[at[0]!]!.at.join() === AT(1, -1, 0))!);
  if (!open) return to === AT(1, 1, 1) ? "This brings the corner above its gap, at the front right." : "This lines the corner up, ready to go in.";
  return to === AT(1, 1, 1) ? "The top slides the corner into the gap." : "The top takes the corner out of the way.";
}
/** What a turn does to a corner and its edge, on their way in together. */
function pair(cube: Cube, move: string, task: Task): string {
  if ("xyz".includes(move[0]!)) return "Turn all of it, so the gap these two go in is at the front right.";
  const next = applyMove(cube, move);
  const [corner, edge] = task.find as [string[], string[]];
  const spots = (c: Cube, want: string[]) => pieceOf(c, want).join();
  const [cornerMoves, edgeMoves] = [corner, edge].map((want) => spots(cube, want) !== spots(next, want));
  const isHome = (c: Cube) => [corner, edge].every((want) => settled(c, pieceOf(c, want)));
  const kept = task.home.filter((h) => h.join() !== corner.join() && h.join() !== edge.join());
  const open = (c: Cube) => kept.some((h) => !settled(c, pieceOf(c, h)));
  const who = cornerMoves && edgeMoves ? "both of them" : cornerMoves ? "the corner" : "the edge";
  const [touchedBefore, touching] = [touch(cube, corner, edge), touch(next, corner, edge)];
  const met = touching && !touchedBefore ? " Now they're side by side with their colours matching." : "";
  if (isHome(next)) return "This closes the gap with both of them in it, and puts your cross back.";
  if (move[0] !== "U") {
    if (!open(cube) && open(next)) return `This opens the gap.${cornerMoves || edgeMoves ? ` It takes ${who} along.` : " Both of them stay on top."} It moves part of your cross, but that comes back.${met}`;
    if (open(cube) && !open(next)) return `This closes the gap, and your cross is back.${met || (cornerMoves || edgeMoves ? ` It takes ${who} along.` : "")}`;
    return `This keeps the gap open.${met}`;
  }
  if (open(cube)) return cornerMoves || edgeMoves ? `With the gap open, the top moves ${who}${cornerMoves && edgeMoves ? "" : `, and ${cornerMoves ? "the edge" : "the corner"} stays put`}.${met}` : "The top turns, and both of them stay put.";
  if (cornerMoves && edgeMoves) return "The top takes them round to where the next turns need them.";
  return cornerMoves ? "This brings the corner round. Its edge is still down in the gap." : edgeMoves ? "This brings the edge round. Its corner is still down in the gap." : "This turns the top to make room.";
}
/** Side by side, with the colours on both sides they share matching: they move as one block. */
export function touch(cube: Cube, corner: string[], edge: string[]): boolean {
  const [c, e] = [pieceOf(cube, corner), pieceOf(cube, edge)];
  return e.every((i) => c.some((k) => SPOTS[k]!.face === SPOTS[i]!.face && cube[k] === cube[i]));
}
/** The colours that say where a piece goes: every one it has but white. */
export const others = (want: string[]): string => want.filter((c) => c !== "U").map((c) => name(c)).join(" and ");
