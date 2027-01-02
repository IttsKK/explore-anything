import { applyMoves, CORNERS, EDGES, holdFor, isSolved, OUT, spotIndex, SPOTS, tableOf, type Cube, type Vec } from "./cube.ts";
import { pairs } from "./pairs.ts";
import { Session, name, cap, Y, TOP, homeOf, settled, bottomEdges, middleEdges, topEdges, bottomCorners, topCorners, homes, away, FRONT_RIGHT_TOP, FRONT_RIGHT_LOW, colours, wantedLow, sameSet, slotCorner, type Part } from "./task.ts";

export const STAGES = ["White cross", "White corners", "Middle layer", "Yellow cross", "Match the edges", "Place the corners", "Turn the corners"] as const;

/** layers: the beginner's way. pairs: the same, but each white corner goes in together with the edge above it (F2L). */
export type Method = "layers" | "pairs";
const PAIRED = ["White cross", "First two layers", ...STAGES.slice(3)] as const;
export const stagesOf = (method: Method): readonly string[] => (method === "pairs" ? PAIRED : STAGES);

/**
 * The beginner's method, one piece at a time, held white down and yellow up. Everything after the
 * cross uses the few move patterns people learn by hand, so what they practise here is the real thing.
 */
export function learn(cube: Cube, method: Method = "layers"): Part[] {
  const s = new Session(cube);
  s.part(undefined, "Hold it yellow up", "White goes on the bottom, so the part you've finished stays out of the way. Keep green facing you.", () => s.go(holdFor(s.cube, "D", "F")));
  cross(s);
  if (method === "pairs") pairs(s);
  else {
    whiteCorners(s);
    middle(s);
  }
  yellowCross(s);
  yellowEdges(s);
  placeCorners(s);
  turnCorners(s);
  // Freeing a stuck piece is the first step of putting in the one after it.
  for (let i = s.parts.length - 2; i >= 0; i--) if (s.parts[i]!.stage && !s.parts[i]!.task) s.parts[i]!.task = s.parts[i + 1]!.task!;
  // One stage does the work of two, so everything after it is a number lower.
  return method === "pairs" ? s.parts.map((p) => (p.stage && p.stage > 2 ? { ...p, stage: p.stage - 1 } : p)) : s.parts;
}
const SIDES = ["F", "R", "B", "L"] as const;
const FACE_TURNS = ["U", "R", "F", "D", "L", "B"].flatMap((f) => [f, f + "'", f + "2"]);

/**
 * White edges, nearest first, each the way people learn it: up to the top with white facing up, round until its
 * other colour meets its middle, then swung down. A search over just the edges that matter finds the way up.
 */
function cross(s: Session): void {
  const other = (c: string[]) => c.find((x) => x !== "U")!;
  for (let n = 0; n < 4; n++) {
    const kept = bottomEdges.filter((at) => settled(s.cube, at));
    const left = bottomEdges.filter((at) => !kept.includes(at));
    if (!left.length) return;
    const best = left
      .map((at) => ({ colour: other(homeOf(s.cube, at)), path: [...bring(s.cube, [...kept, at], above(at)), `${sideOf(at)}2`] }))
      .sort((a, b) => a.path.length - b.path.length)[0]!;
    const mine = ["U", best.colour];
    s.task = { title: `${cap(name(best.colour))} and white edge`, say: `Find the piece with just white and ${name(best.colour)}. Get it to the bottom with white facing down and ${name(best.colour)} touching the ${name(best.colour)} middle.${kept.length ? ` Keep the ${kept.length === 1 ? "one" : kept.length} you have.` : ""}`, find: [mine], home: homes(s.cube, [mine]).filter((h) => h.length === 2 && h.includes("U")) };
    s.part(1, `${cap(name(best.colour))} and white edge`, `Up to the top with white facing up, round until its ${name(best.colour)} side meets the ${name(best.colour)} middle, then turn that side twice and it swings underneath.`, () => s.go(best.path), "see");
  }
}
const sideOf = (at: number[]) => at.map((i) => SPOTS[i]!.face).find((f) => f !== "D")!;
/** The place on top straight above an edge's home, its white side up: one half turn from home. */
function above(at: number[]): number[] {
  const [x, , z] = SPOTS[at[0]!]!.at;
  return at.map((i) => { const { face } = SPOTS[i]!; return spotIndex([x, 1, z], OUT[face === "D" ? "U" : face]); });
}
/** Shortest turns that put these edges home together, with the last of them at `to` instead. */
function bring(cube: Cube, homes: number[][], last: number[]): string[] {
  const find = (at: number[]) => {
    const want = homeOf(cube, at);
    const place = EDGES.find((e) => e.every((i) => want.includes(cube[i]!)) && new Set(e.map((i) => cube[i])).size === 2)!;
    return place.find((i) => cube[i] === want[0])!;
  };
  const side = sideOf(homes.at(-1)!);
  const start = homes.map(find);
  const goal = [...homes.slice(0, -1), last].map((at) => at[0]!).join();
  if (start.join() === goal) return [];
  // A sticker at place p goes to where the table says p came from.
  const to = FACE_TURNS.map((m) => { const t = tableOf(m); const f = new Uint8Array(54); for (let i = 0; i < 54; i++) f[t[i]!] = i; return f; });
  const seen = new Map<string, [string, number]>([[start.join(), ["", -1]]]);
  let edge = [start];
  while (edge.length) {
    const next: number[][] = [];
    for (const at of edge) {
      for (let m = 0; m < to.length; m++) {
        const then = at.map((p) => to[m]![p]!);
        const key = then.join();
        // Up and then down by the same side would run together as one turn, and hide the steps.
        if (seen.has(key) || (key === goal && FACE_TURNS[m]![0] === side)) continue;
        seen.set(key, [at.join(), m]);
        if (key === goal) {
          const path: string[] = [];
          for (let k = key; seen.get(k)![1] >= 0; k = seen.get(k)![0]) path.unshift(FACE_TURNS[seen.get(k)![1]]!);
          return path;
        }
        next.push(then);
      }
    }
    edge = next;
  }
  throw new Error("No way to place those edges");
}

function whiteCorners(s: Session): void {
  const TRIGGER = "R U R' U'";
  /** How many times the four turns take, for the corner above the gap. */
  const goes = (cube: Cube) => { let n = 0; for (let c = cube; !settled(c, slotCorner()); n++) c = applyMoves(c, TRIGGER.split(" ")); return n; };
  for (let guard = 0; guard < 12; guard++) {
    if (bottomCorners.every((at) => settled(s.cube, at))) return;
    // One waiting on top is ready to go in; otherwise a wrong one comes out first.
    const ready = topCorners.some((at) => at.some((i) => s.cube[i] === "U"));
    if (!ready) {
      s.task = undefined;
      s.part(2, "Free a stuck corner", "A white corner is in the bottom but in the wrong place or twisted. The same four turns lift it out to the top.", () => {
        s.go(Y.find((y) => { const c = applyMoves(s.cube, y); return !settled(c, bottomCorners.find((b) => SPOTS[b[0]!]!.at.join() === FRONT_RIGHT_LOW.join())!); })!);
        s.go(TRIGGER);
      });
      continue;
    }
    // Fewest turns to get one over its slot.
    const plan = Y.flatMap((y) => TOP.map((u) => [...y, ...u]))
      .filter((moves) => { const t = new Session(applyMoves(s.cube, moves)); return sameSet(colours(t, FRONT_RIGHT_TOP), wantedLow(t)); })
      .sort((a, b) => a.length + 4 * goes(applyMoves(s.cube, a)) - b.length - 4 * goes(applyMoves(s.cube, b)))[0]!;
    const after = new Session(applyMoves(s.cube, plan));
    const pair = `${name(after.centre("F"))} and ${name(after.centre("R"))}`;
    const slot = slotCorner();
    const mine = homeOf(after.cube, slot);
    s.task = { title: `White, ${pair} corner`, say: `It belongs at the bottom between the ${pair} middles, white facing down. Hold that gap front right and bring the corner above it. These four turns, as many times as it takes, put it in.`, find: [mine], pattern: TRIGGER, home: homes(s.cube, [mine]).filter((h) => h.includes("U")) };
    const n = goes(after.cube);
    s.part(2, `White, ${pair} corner`, `Bring it above the gap between the ${pair} middles, front right. Then repeat the same four turns until it drops in the right way up: right up, top left, right down, top right.`, () => {
      s.go(plan);
      for (let i = 0; i < n; i++) s.go(TRIGGER);
    }, "see");
  }
}

const TOP_FRONT: Vec = [0, 1, 1];
function middle(s: Session): void {
  const RIGHT = "U R U' R' U' F' U F";
  const LEFT = "U' L' U L U F U' F'";
  for (let guard = 0; guard < 12; guard++) {
    if (middleEdges.every((at) => settled(s.cube, at))) return;
    const ready = topEdges.some((at) => at.every((i) => s.cube[i] !== "D"));
    if (!ready) {
      s.task = undefined;
      s.part(3, "Free a stuck edge", "This edge is in the middle layer but in the wrong place or flipped. Putting any edge in here pushes it out to the top.", () => {
        s.go(Y.find((y) => { const c = applyMoves(s.cube, y); return !settled(c, middleEdges.find((e) => SPOTS[e[0]!]!.at.join() === "1,0,1")!); })!);
        s.go(RIGHT);
      });
      continue;
    }
    const plan = Y.flatMap((y) => TOP.map((u) => [...y, ...u]))
      .filter((moves) => { const t = new Session(applyMoves(s.cube, moves)); return t.at(TOP_FRONT, "F") === t.centre("F") && t.at(TOP_FRONT, "U") !== "D"; })
      .sort((a, b) => a.length - b.length)[0]!;
    const t = new Session(applyMoves(s.cube, plan));
    const [front, top] = [t.at(TOP_FRONT, "F"), t.at(TOP_FRONT, "U")];
    const right = top === t.centre("R");
    const mine = [front, top];
    s.task = { title: `${cap(name(front))} and ${name(top)} edge`, say: `Line its ${name(front)} side up with the ${name(front)} middle and hold that side facing you. These turns put it in the gap on the ${right ? "right" : "left"}.`, blind: `Bring it to the top and turn until the colour on its side meets the middle that matches. Hold that side facing you. If its top colour belongs on the right: ${RIGHT}. On the left: ${LEFT}.`.replaceAll("'", "′"), find: [mine], pattern: right ? RIGHT : LEFT, home: homes(s.cube, [mine]) };
    s.part(3, `${cap(name(front))} and ${name(top)} edge`, `Line its ${name(front)} side up with the ${name(front)} middle. Its top is ${name(top)}, so it belongs on the ${right ? "right" : "left"}: turn the top away from there, then bring it round and in.`, () => {
      s.go(plan);
      s.go(right ? RIGHT : LEFT);
    }, "see");
  }
}

const TOP_EDGE: Record<(typeof SIDES)[number], Vec> = { F: [0, 1, 1], R: [1, 1, 0], B: [0, 1, -1], L: [-1, 1, 0] };
function yellowCross(s: Session): void {
  const ALG = "F R U R' U' F'";
  s.task = { title: "Yellow cross", say: "Look at the four edges on top. A yellow line: hold it left to right. An L: point it back and left. Neither: any way. Do this until there's a cross.", find: [], pattern: ALG, home: homes(s.cube), also: "cross" };
  const up = () => SIDES.filter((f) => s.at(TOP_EDGE[f], "U") === "D");
  for (let guard = 0; guard < 4 && up().length < 4; guard++) {
    const n = up().length;
    const line = n === 2 && ((up().includes("F") && up().includes("B")) || (up().includes("L") && up().includes("R")));
    const [title, why] = n === 0
      ? ["No yellow edges yet", "Look only at the top edges, not the corners. None are yellow, so do these six turns from any side to get two."]
      : line
        ? ["From a line to a cross", "Hold the yellow line going left to right. The same six turns finish the cross."]
        : ["From an L to a line", "Hold the yellow L so it points to the back and the left, like nine o'clock. The six turns make it a line."];
    s.part(4, title, why, () => {
      if (line) { if (up().includes("F")) s.go("U"); }
      else if (n === 2) while (!(up().includes("B") && up().includes("L"))) s.go("U");
      s.go(ALG);
    }, "see");
  }
}

/** Tries turning the cube and the top, then the pattern, once or twice; keeps the shortest that works. */
function reach(s: Session, alg: string, done: (c: Cube) => boolean, before: string[][]): string[][] {
  const tries = before.map((b) => [...b, ...alg.split(" ")]);
  const once = tries.filter((t) => done(applyMoves(s.cube, t))).sort((a, b) => a.length - b.length)[0];
  if (once) return [once];
  for (const a of [...tries].sort((x, y) => x.length - y.length)) for (const b of tries) if (done(applyMoves(s.cube, [...a, ...b]))) return [a, b];
  throw new Error("That stage has no way through");
}
const edgesDone = (c: Cube) => topEdges.every((at) => settled(c, at));
const matches = (c: Cube) => TOP.find((u) => edgesDone(applyMoves(c, u)));

function yellowEdges(s: Session): void {
  const ALG = "R U R' U R U2 R' U";
  s.task = { title: "Match the edges", say: "Turn the top until two edges side by side match their middles. Hold those at the back and right, then do this. Only opposite ones? Do it once and look again.", find: [], pattern: ALG, home: [...homes(s.cube), ...topEdges.map((at) => homeOf(s.cube, at))] };
  const spin = matches(s.cube);
  if (spin) {
    s.part(5, "Line up the cross", "The four yellow edges are already in the right order. Turn the top until their sides match the middles.", () => s.go(spin));
    return;
  }
  const runs = reach(s, ALG, (c) => !!matches(c), Y);
  for (const [i, run] of runs.entries()) {
    s.part(5, runs.length === 2 && i === 0 ? "Get two neighbours matching" : "Swap the front and left edges", "The cross is yellow, but its sides have to match the middles too. This pattern swaps two edges and leaves everything below alone.", () => {
      s.go(run);
      if (i === runs.length - 1) s.go(matches(s.cube)!);
    });
  }
}

function placeCorners(s: Session): void {
  const placed = (c: Cube) => topCorners.every((at) => sameSet(at.map((i) => c[i]!), homeOf(c, at)));
  if (placed(s.cube)) return;
  s.task = { title: "Place the corners", say: "Find a corner already between its three colours, twisted or not. Hold it front right and do this, once or twice. None? Do it from any side and look again.", find: [], pattern: "U R U' L' U R' U' L", home: [...homes(s.cube), ...topEdges.map((at) => homeOf(s.cube, at))], also: "placed" };
  const runs = reach(s, "U R U' L' U R' U' L", placed, Y);
  for (const run of runs) {
    s.part(6, "Send the corners round", "A corner is in the right place when its three colours match the three sides it touches, even if it's twisted. This keeps the front right one still and moves the other three round.", () => s.go(run));
  }
}

function turnCorners(s: Session): void {
  s.task = { title: "Turn the corners", say: "Hold a corner without yellow on top at front right. Repeat this until it has, then turn only the top for the next one. It looks broken until the last.", find: [], pattern: "R' D' R D", home: [...EDGES, ...CORNERS].map((at) => homeOf(s.cube, at)) };
  const yellow = () => s.at(FRONT_RIGHT_TOP, "U") === "D";
  for (let i = 0; i < 4 && !isSolved(s.cube); i++) {
    const last = () => topCorners.every((at) => at.some((k) => SPOTS[k]!.face === "U" && s.cube[k] === "D"));
    if (last()) break;
    s.part(7, "Turn this corner yellow up", "Repeat these four turns until the front right corner is yellow on top. The rest will look broken: keep going, it comes back. Only turn the top to fetch the next corner, never the whole cube.", () => {
      while (yellow()) s.go("U");
      while (!yellow()) s.go("R' D' R D");
    });
  }
  const spin = TOP.find((u) => isSolved(applyMoves(s.cube, u)));
  if (!spin) throw new Error("The beginner method didn't finish");
  s.part(7, "One last turn", "Every corner is yellow up and everything below has fallen back into place. Line up the top.", () => s.go(spin));
}
