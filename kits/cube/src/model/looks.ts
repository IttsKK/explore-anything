import { applyMoves, holdFor, inverse, parseMoves, SOLVED, SPOTS, type Cube } from "./cube.ts";
import { touch } from "./explain.ts";
import { homeOf, name, pieceOf, slotCorner, slotEdge, type Part } from "./task.ts";

/** One way it can look, as a picture to pick: what to look for, and what's done about it. */
export interface Sight { id: string; name: string; does: string; /** An example of it: only the squares to look at have colours. */ cube: Cube }
/** A few turns to pick, to see what they'd do. */
export interface Way { id: string; moves: string[] }
/** Something to look at on their own cube, and pick, before any turns are given. */
export interface Look {
  ask: string;
  /** What they need to know to answer, when which piece it is isn't enough. */
  about?: string;
  /** Squares that stay bright, when it isn't one piece that's being looked at. */
  find?: number[];
  sights?: Sight[];
  ways?: Way[];
  right: string;
  /** What to look at, when they'd like help: said in a line, and pointed out on the cube. */
  hint: string;
  tell: number[];
  /** Why one they picked isn't it, on this very cube. */
  no(id: string): string;
  /** Said once they have it. */
  yes: string;
}

/** Held the way every stage is: yellow up, green in front. */
const HOME = applyMoves(SOLVED, holdFor(SOLVED, "D", "F"));
const at = (cube: Cube, want: string[]) => SPOTS[pieceOf(cube, want)[0]!]!.at;
const high = (cube: Cube, want: string[]) => at(cube, want)[1] === 1;
const white = (cube: Cube, want: string[]) => pieceOf(cube, want).find((i) => cube[i] === "U")!;
const middle = (i: number) => i % 9 === 4;
/** Just these pieces, and the middles of the sides they belong to. */
const just = (cube: Cube, pieces: string[][], all: (i: number) => boolean = middle): Cube => { const on = new Set(pieces.flatMap((p) => pieceOf(cube, p))); return [...cube].map((c, i) => (on.has(i) || all(i) ? c : "?")).join(""); };
const before = (turns: string) => applyMoves(HOME, inverse(parseMoves(turns)));
/** An example in the colours of the piece in hand, so the picture looks like theirs. */
const inColours = (cube: Cube, now: Cube): Cube => { const [f, r] = [now[22]!, now[13]!]; const to: Record<string, string> = { [HOME[22]!]: f, [HOME[13]!]: r, [HOME[40]!]: now[40]!, [HOME[49]!]: now[49]! }; return [...cube].map((c) => to[c] ?? c).join(""); };

const PAIR = () => [slotCorner(), slotEdge()].map((p) => homeOf(HOME, p));
export type PairLook = "match" | "apart" | "clash" | "whiteUp" | "cornerIn" | "edgeIn" | "bothIn";
/** What a corner and its edge look like, by what anyone can see: white on top, touching or not, colours matching or not. */
export function pairLook(cube: Cube, corner: string[], edge: string[]): PairLook {
  if (!high(cube, corner)) return high(cube, edge) ? "cornerIn" : "bothIn";
  if (!high(cube, edge)) return "edgeIn";
  if (SPOTS[white(cube, corner)]!.face === "U") return "whiteUp";
  const [c, e] = [at(cube, corner), at(cube, edge)];
  return c.reduce((n, v, k) => n + Math.abs(v - e[k]!), 0) > 1 ? "apart" : touch(cube, corner, edge) ? "match" : "clash";
}
/** Each with the turns that put that example in. */
export const PAIRS: Record<PairLook, { name: string; does: string; turns: string }> = {
  match: { name: "Touching, colours match", does: "Take them in as one", turns: "U R U' R'" },
  apart: { name: "Apart", does: "Make them meet", turns: "R U R'" },
  clash: { name: "Touching, colours clash", does: "Split them up first", turns: "F' U F U2 R U R'" },
  whiteUp: { name: "White on top", does: "Tip the corner first", turns: "R U2 R' U' R U R'" },
  cornerIn: { name: "Only the corner is down", does: "Lift it out to its edge", turns: "U R U2 R' F' U2 F" },
  edgeIn: { name: "Only the edge is down", does: "Lift it out to its corner", turns: "R U' R' F' U2 F" },
  bothIn: { name: "Both are down", does: "Take both out first", turns: "R U' R' U2 R U R' F' U' F" },
};
const ON_TOP: PairLook[] = ["match", "apart", "clash", "whiteUp"];
const STUCK: PairLook[] = ["cornerIn", "edgeIn", "bothIn"];

function seePair(cube: Cube, [corner, edge]: [string[], string[]]): Look {
  const right = pairLook(cube, corner, edge);
  const [c, e] = [pieceOf(cube, corner), pieceOf(cube, edge)];
  const face = (i: number) => SPOTS[i]!.face;
  const meeting = [...c.filter((i) => e.some((k) => face(k) === face(i))), ...e.filter((i) => c.some((k) => face(k) === face(i)))];
  const HINT: Record<PairLook, string> = {
    whiteUp: "Look at the corner's white square. Which way does it face?",
    match: "They touch. Look at the colours side by side.",
    clash: "They touch. Look at the colours side by side.",
    apart: "White isn't on top. Is the edge right beside the corner?",
    cornerIn: "Look in the gap at the front right. Which one is in it?",
    edgeIn: "Look in the gap at the front right. Which one is in it?",
    bothIn: "Look in the gap at the front right. Which one is in it?",
  };
  const pick = (ids: PairLook[]) => ids.map((id) => ({ id, name: PAIRS[id].name, does: PAIRS[id].does, cube: inColours(just(before(PAIRS[id].turns), PAIR()), cube) }));
  return {
    ask: "How do these two look?", right, hint: HINT[right],
    sights: pick(ON_TOP.includes(right) ? ON_TOP : STUCK),
    tell: right === "whiteUp" ? [white(cube, corner)] : right === "match" || right === "clash" ? meeting : [...c, ...e],
    yes: `${PAIRS[right].name}. ${PAIRS[right].does}.`,
    no: (id) => right === "whiteUp" ? "White is on top, so that comes first."
      : STUCK.includes(right) ? `${high(cube, corner) ? "The corner is on top" : "The corner is down in the gap"}, and the edge is ${high(cube, edge) ? "on top" : high(cube, corner) ? "down in the gap" : "down too"}.`
      : id === "whiteUp" ? "White is on a side here, not on top."
      : right === "apart" ? "They aren't touching."
      : id === "apart" ? "They're side by side already."
      : right === "clash" ? "They touch, but the colours side by side are different." : "Look again: the colours side by side are the same.",
  };
}
/** Every pair ends with the gap opened, the top turned and the gap closed. Which side opens it, and which way the top goes, is what there is to see. */
function seeWayIn(cube: Cube, moves: string[], [corner, edge]: [string[], string[]]): Look {
  const key = moves.join(" ");
  const RIGHT = ["R U R'", "R U' R'", "R U2 R'"];
  const FRONT = ["F' U' F", "F' U F", "F' U2 F"];
  const n = Math.max(RIGHT.indexOf(key), FRONT.indexOf(key));
  const other = n === 1 ? 0 : 1;
  const joined = touch(cube, corner, edge);
  const c = pieceOf(cube, corner);
  return {
    ask: "Which turns put them in?", right: key,
    ways: [n, other].sort().flatMap((k) => [RIGHT[k]!, FRONT[k]!]).map((id) => ({ id, moves: id.split(" ") })),
    hint: joined ? `Look at the colour on top of them. ${name(cube[22]!)[0]!.toUpperCase()}${name(cube[22]!).slice(1)}: the right side opens. ${name(cube[13]!)[0]!.toUpperCase()}${name(cube[13]!).slice(1)}: the front.` : "Open the gap with the side white is facing.",
    tell: joined ? [...c, ...pieceOf(cube, edge)].filter((i) => SPOTS[i]!.face === "U") : [white(cube, corner)],
    yes: joined ? "That takes them in as one." : "That makes them meet on the way in.",
    no: () => "They didn't go in that way. Try another.",
  };
}

const EDGE = { up: "U F2", side: "U' R' F R", under: "F2 U F2" };
function seeCross(cube: Cube, mine: string[]): Look {
  const w = white(cube, mine);
  const right = at(cube, mine)[1] === -1 && SPOTS[w]!.face === "D" ? "under" : SPOTS[w]!.face === "U" ? "up" : "side";
  const c = mine.find((x) => x !== "U")!;
  const colour = name(c);
  const show = (turns: string) => [...just(before(turns), [["U", HOME[22]!]])].map((x) => (x === HOME[22] ? c : x)).join("");
  return {
    ask: "Where is its white?", right, tell: [w], hint: `Look at the white square of the white and ${colour} edge.`,
    sights: [
      { id: "up", name: "On top", does: "Line it up, swing it down", cube: show(EDGE.up) },
      { id: "side", name: "On a side", does: "Turn it until white is on top", cube: show(EDGE.side) },
      { id: "under", name: "Underneath", does: "Bring it back up, line it up", cube: show("F2 U") },
    ],
    yes: right === "up" ? "On top. Line it up, swing it down." : right === "side" ? "On a side. Get white on top first." : "Underneath, in the wrong place. Back up first.",
    no: () => (right === "up" ? "Its white is facing up." : right === "side" ? "Its white is on a side." : "Its white is facing down."),
  };
}
const FOUR = "R U R' U'";
function seeCorner(cube: Cube, mine: string[]): Look {
  const w = white(cube, mine);
  const face = SPOTS[w]!.face;
  const right = face === "R" ? "once" : face === "U" ? "three" : "five";
  const corner = homeOf(HOME, slotCorner());
  const show = (times: number) => inColours(just(before(Array(times).fill(FOUR).join(" ")), [corner]), cube);
  return {
    ask: "Which way does its white face?", right, tell: [w], hint: "Look at the corner's white square.",
    sights: [
      { id: "once", name: "To the right", does: "The four turns, once", cube: show(1) },
      { id: "three", name: "Up", does: "The four turns, three times", cube: show(3) },
      { id: "five", name: "Towards you", does: "The four turns, five times", cube: show(5) },
    ],
    yes: right === "once" ? "To the right, so once does it." : right === "three" ? "Up, so it takes three goes." : "Towards you, so it takes five goes.",
    no: () => `White faces ${face === "R" ? "right" : face === "U" ? "up" : "you"} here.`,
  };
}
const RIGHT = "U R U' R' U' F' U F";
const LEFT = "U' L' U L U F U' F'";
/** Where an edge goes from its middle, by its other colour. Its first colour is the side it's held over. */
function seeEdge(cube: Cube, [front, top]: [string, string]): Look {
  const right = top === cube[13] ? "right" : "left";
  const show = (turns: string, want: string[]) => [...just(before(turns), [want])].map((c) => ({ [HOME[22]!]: cube[22]!, [HOME[13]!]: cube[13]!, [HOME[40]!]: cube[40]! })[c] ?? c).join("");
  return {
    ask: `Where does ${name(top)} belong?`, about: `The ${name(front)} side goes over the ${name(front)} middle, in front.`, right,
    tell: [...pieceOf(cube, [front, top]), right === "right" ? 13 : 40], hint: `Find the ${name(top)} middle. Is it on your right or your left?`,
    sights: [
      { id: "left", name: "On the left", does: "Start by turning the top right", cube: show(LEFT, [HOME[22]!, HOME[40]!]) },
      { id: "right", name: "On the right", does: "Start by turning the top left", cube: show(RIGHT, [HOME[22]!, HOME[13]!]) },
    ],
    yes: `On the ${right}.`,
    no: () => `The ${name(top)} middle is on the ${right}.`,
  };
}
const SIX = "F R U R' U' F'";
function seeShape(cube: Cube): Look {
  const up = [1, 3, 5, 7].filter((i) => cube[i] === "D");
  const right = up.length < 2 ? "dot" : (up[0]! + up[1]!) === 8 ? "line" : "corner";
  const show = (yellow: number[]) => [...HOME].map((_, i) => (i === 4 || yellow.includes(i) ? "D" : "?")).join("");
  return {
    ask: "What do the yellow edges make?", right, tell: [4, ...up], about: "Only the four edges on top count, not the corners.", find: [1, 3, 4, 5, 7],
    hint: "Are two of them yellow? Then are those across from each other, or next to each other?",
    sights: [
      { id: "line", name: "A line", does: "The six turns, once", cube: show([3, 5]) },
      { id: "corner", name: "An L", does: "They make it a line", cube: show([1, 3]) },
      { id: "dot", name: "Just the middle", does: "They make an L or a line", cube: show([]) },
    ],
    yes: right === "line" ? "A line. Hold it left to right." : right === "corner" ? "An L. Hold it at the back and left." : "Just the middle. Any side will do.",
    no: () => (right === "dot" ? "None of the four edges is yellow on top." : right === "line" ? "The two yellow edges are across from each other." : "The two yellow edges are next to each other."),
  };
}

/** What there is to see before the next turn of this part, if this is the moment for it. */
export function lookFor(stage: string, cube: Cube, part: Part, made: number): Look | undefined {
  const { task, moves, look } = part;
  if (!task || !look) return undefined;
  // Once it's held right: turning all of it isn't part of what there is to work out. A corner is brought over its gap first, too.
  const first = moves.findIndex((m) => !(stage === "White corners" ? "xyzU" : "xyz").includes(m[0]!));
  if (made !== Math.max(0, first)) return undefined;
  if (stage === "White cross") return seeCross(cube, task.find[0]!);
  if (stage === "White corners") return seeCorner(cube, task.find[0]!);
  if (stage === "Middle layer") return seeEdge(cube, task.find[0] as [string, string]);
  if (stage === "First two layers") return look === "in" ? seeWayIn(cube, moves, task.find as [string[], string[]]) : seePair(cube, task.find as [string[], string[]]);
  return stage === "Yellow cross" ? seeShape(cube) : undefined;
}

/** What's shown before a stage is tried: one of each thing to look for, and its turns. */
export const SHOWN: Record<string, { title: string; say: string; turns: string; about: string[] }[]> = {
  "White cross": [
    { title: "White on top", say: "Turn the top until its other colour meets its middle. Then swing it down.", turns: EDGE.up, about: ["UF"] },
    { title: "White on a side", say: "It comes in from the side instead, so white ends up underneath.", turns: EDGE.side, about: ["UF"] },
  ],
  "White corners": [{ title: "Over its gap, then four turns", say: "The same four every time. They go round until white is underneath.", turns: FOUR, about: ["UFL"] }],
  "Middle layer": [
    { title: "It goes to the right", say: "Turn the top away, lift the corner out, and take the two in together.", turns: RIGHT, about: ["FL"] },
    { title: "It goes to the left", say: "The same, with the other hand.", turns: LEFT, about: ["FR"] },
  ],
  "First two layers": [
    { title: PAIRS.match.name, say: "They move as one. Open the gap, slide them over it, close it.", turns: PAIRS.match.turns, about: ["UFL", "FL"] },
    { title: PAIRS.apart.name, say: "Open the gap with the side white faces. They meet on the way in.", turns: PAIRS.apart.turns, about: ["UFL", "FL"] },
    { title: PAIRS.clash.name, say: "Split them first. Now they're apart, and go in like the last one.", turns: PAIRS.clash.turns, about: ["UFL", "FL"] },
    { title: PAIRS.whiteUp.name, say: "Tip the corner over first. Then they're apart again.", turns: PAIRS.whiteUp.turns, about: ["UFL", "FL"] },
  ],
  "Yellow cross": [{ title: "A line becomes a cross", say: "Hold the yellow line left to right. These six turns do it.", turns: SIX, about: [] }],
};
