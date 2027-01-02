import { describe, expect, it } from "vitest";
import { scramble } from "../src/guide/goal.ts";
import { applyMove, applyMoves, holdFor, inverse, parseMoves, SOLVED, SPOTS, type Cube } from "../src/model/cube.ts";
import { explain, touch } from "../src/model/explain.ts";
import { learn, stagesOf, type Method } from "../src/model/learn.ts";
import { lookFor, PAIRS, pairLook, type Look, type PairLook } from "../src/model/looks.ts";
import { f2lCases, HOME, pairOf } from "../src/model/drill.ts";
import { already, tally } from "../src/model/tally.ts";
import { away, pieceOf, settled, type Task } from "../src/model/task.ts";
import { introFor } from "../src/model/teach.ts";

const cubes = Array.from({ length: 80 }, () => applyMoves(SOLVED, [...holdFor(SOLVED, "D", "F"), ...scramble()]));
/** Every piece of a solve: the cube before it, and all its turns. */
function* pieces(cube: Cube, method: Method) {
  let now = applyMoves(cube, holdFor(cube, "D", "F"));
  const parts = learn(now, method).filter((p) => p.stage || (now = applyMoves(now, p.moves), false));
  for (let i = 0; i < parts.length; ) {
    const { task, stage } = parts[i]!;
    const moves: string[] = [];
    while (i < parts.length && parts[i]!.task === task) moves.push(...parts[i++]!.moves);
    yield { now, moves, task: task as Task, stage: stagesOf(method)[stage! - 1]! };
    now = applyMoves(now, moves);
  }
}

/** Everything there is to look at in a solve, with what the plan does next. */
function* looks(cube: Cube, method: Method): Generator<{ now: Cube; look: Look; rest: string[]; stage: string; task: Task }> {
  let now = applyMoves(cube, holdFor(cube, "D", "F"));
  for (const part of learn(now, method)) for (const [made, move] of part.moves.entries()) {
    const stage = part.stage ? stagesOf(method)[part.stage - 1]! : "";
    const look = stage ? lookFor(stage, now, part, made) : undefined;
    if (look) yield { now, look, rest: part.moves.slice(made), stage, task: part.task! };
    now = applyMove(now, move);
  }
}
const white = (cube: Cube, want: string[]) => SPOTS[pieceOf(cube, want).find((i) => cube[i] === "U")!]!;

describe("what there is to look at", () => {
  const all = cubes.flatMap((cube) => (["layers", "pairs"] as const).flatMap((m) => [...looks(cube, m)]));
  it("comes up in every stage that has a choice", () => {
    expect([...new Set(all.map((x) => x.stage))].sort()).toEqual(["First two layers", "Middle layer", "White corners", "White cross", "Yellow cross"]);
  });
  it("has one right answer among the pictures, something to point at, and a reason for every wrong one", () => {
    for (const { look } of all) {
      const ids = (look.sights ?? look.ways)!.map((x) => x.id);
      expect(ids).toContain(look.right);
      expect(new Set(ids).size).toBe(ids.length);
      expect(look.tell.length).toBeGreaterThan(0);
      for (const id of ids) if (id !== look.right) expect(look.no(id).length).toBeGreaterThan(10);
      // Each picture shows something the others don't.
      if (look.sights) expect(new Set(look.sights.map((s) => s.cube)).size).toBe(look.sights.length);
    }
  });
  it("only one of the turns offered puts the pair in, and it's the plan's", () => {
    let n = 0;
    for (const { now, look, rest, task } of all) {
      if (!look.ways) continue;
      n++;
      expect(look.right).toBe(rest.join(" "));
      expect(look.ways.filter((w) => !away(applyMoves(now, w.moves), task).length).map((w) => w.id)).toEqual([look.right]);
      // What the help says to look at gives the side that opens.
      const [corner, edge] = task.find as [string[], string[]];
      const top = pieceOf(now, corner).find((i) => i < 9)!;
      if (touch(now, corner, edge)) expect(now[top]).toBe(now[look.right[0] === "R" ? 22 : 13]);
      else expect(white(now, corner).face).toBe(look.right[0]);
    }
    expect(n).toBeGreaterThan(200);
  });
  it("says what's true of a pair, and of every wrong guess about it", () => {
    for (const { now, look, task, stage } of all) {
      if (stage !== "First two layers" || !look.sights) continue;
      const [corner, edge] = task.find as [string[], string[]];
      const [c, e] = [SPOTS[pieceOf(now, corner)[0]!]!.at, SPOTS[pieceOf(now, edge)[0]!]!.at];
      const beside = c.reduce((n, v, k) => n + Math.abs(v - e[k]!), 0) === 1;
      const facts: [RegExp, boolean][] = [
        [/White is on top/, white(now, corner).face === "U"], [/White is on a side/, white(now, corner).face !== "U"],
        [/aren't touching/, !beside], [/side by side already/, beside], [/They touch/, beside],
        [/side by side are different/, !touch(now, corner, edge)], [/side by side are the same/, touch(now, corner, edge)],
        [/The corner is on top/, c[1] === 1], [/corner is down/, c[1] < 1], [/edge is on top/, e[1] === 1], [/edge is down/, e[1] < 1],
      ];
      for (const { id } of look.sights) if (id !== look.right) { const said = look.no(id); for (const [about, is] of facts) if (about.test(said)) expect(is, said).toBe(true); }
      if (/They touch/.test(look.hint)) expect(beside).toBe(true);
      if (/White isn't on top/.test(look.hint)) expect(white(now, corner).face).not.toBe("U");
    }
  });
  it("a corner takes as many goes as it says", () => {
    const goes = new Set<string>();
    for (const { look, rest, stage } of all) if (stage === "White corners") goes.add(`${look.right} ${rest.length / 4}`);
    expect([...goes].sort()).toEqual(["five 5", "once 1", "three 3"]);
  });
  it("an edge goes to the side it says", () => {
    for (const { look, rest, stage } of all) if (stage === "Middle layer") expect(rest.join(" ").endsWith("F' U F"), look.right).toBe(look.right === "right");
  });
  it("a white edge's white is where it says", () => {
    for (const { now, look, stage, task } of all) {
      if (stage !== "White cross") continue;
      const { face } = white(now, task.find[0]!);
      expect(look.right).toBe(face === "U" ? "up" : face === "D" ? "under" : "side");
    }
  });
});

describe("the ways a pair can look", () => {
  const [corner, edge] = pairOf() as [string[], string[]];
  it("cover all 41 cases, and each example is what it's called", () => {
    const seen = new Set(f2lCases().map((c) => pairLook(applyMoves(HOME, c.setup), corner, edge)));
    expect([...seen].sort()).toEqual(Object.keys(PAIRS).sort());
    for (const [id, { turns }] of Object.entries(PAIRS)) expect(pairLook(applyMoves(HOME, inverse(parseMoves(turns))), corner, edge), id).toBe(id);
  });
  it("whatever it started as, it goes in as one of the first two", () => {
    for (const c of f2lCases()) {
      const from = applyMoves(HOME, c.setup);
      const look: PairLook = pairLook(from, corner, edge);
      expect(["match", "apart"]).toContain(pairLook(applyMoves(from, c.solve.slice(0, -3)), corner, edge));
      if (look === "match") expect(c.solve.length).toBeLessThan(5);
    }
    // The examples shown before trying say so: both that need something done first end up apart.
    for (const id of ["clash", "whiteUp"] as const) expect(pairLook(applyMoves(HOME, inverse(parseMoves(PAIRS[id].turns).slice(-3))), corner, edge)).toBe("apart");
  });
});

describe("what's done already", () => {
  it("is counted, and said before the stage starts", () => {
    const home = applyMoves(SOLVED, holdFor(SOLVED, "D", "F"));
    expect(["White cross", "White corners", "Middle layer", "First two layers"].map((s) => tally(home, s)!.done)).toEqual([4, 4, 4, 4]);
    // The cube from a real scan that had three white edges in place: it looked as if the cross was skipped.
    const scanned = "RULRUUBUFDRBURFUDRUFLBFLDFFRLRDDRFBFUBLFLDULBDBBDBRDLL";
    const cube = applyMoves(scanned, holdFor(scanned, "D", "F"));
    expect(already(cube, "White cross")).toBe("Three of your four white edges are in place already, so there is one to do.");
    const [first] = [...pieces(scanned, "pairs")];
    expect(introFor("White cross", first!.now)[0]!.say).toContain("Three of your four");
  });
});

describe("what's said about each turn of a pair", () => {
  it("is what happens to the two of them", () => {
    let said = 0;
    for (const cube of cubes) for (const { now, moves, task, stage } of pieces(cube, "pairs")) {
      if (stage !== "First two layers") continue;
      const [corner, edge] = task.find as [string[], string[]];
      let at = now;
      for (const m of moves) {
        const text = explain(at, m, task, 2)!;
        const next = applyMove(at, m);
        said++;
        const kept = away(next, task).filter((w) => w.join() !== corner.join() && w.join() !== edge.join());
        if (/both of them in it/.test(text)) expect(away(next, task)).toEqual([]);
        if (/cross is back|puts your cross back/.test(text)) expect(kept, text).toEqual([]);
        if (/comes back/.test(text)) expect(kept.length).toBeGreaterThan(0);
        if (/side by side/.test(text)) expect(touch(next, corner, edge), text).toBe(true);
        const moved = (w: string[]) => pieceOf(at, w).join() !== pieceOf(next, w).join();
        if (/moves the corner, and the edge stays/.test(text)) expect([moved(corner), moved(edge)]).toEqual([true, false]);
        if (/moves the edge, and the corner stays/.test(text)) expect([moved(corner), moved(edge)]).toEqual([false, true]);
        if (/still down in the gap/.test(text)) expect(Math.min(...[corner, edge].map((w) => SPOTS[pieceOf(next, w)[0]!]!.at[1]))).toBeLessThan(1);
        at = next;
      }
    }
    expect(said).toBeGreaterThan(1000);
  });
});
