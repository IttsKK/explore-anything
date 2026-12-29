import { describe, expect, it } from "vitest";
import { scramble } from "../src/guide/goal.ts";
import { applyMove, applyMoves, COLOUR, holdFor, SOLVED, SPOTS, type Cube, type Face } from "../src/model/cube.ts";
import { explain, touch } from "../src/model/explain.ts";
import { learn, stagesOf, type Method } from "../src/model/learn.ts";
import { already, legsOf, tally } from "../src/model/legs.ts";
import { stepsFor } from "../src/model/steps.ts";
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

describe("a piece's turns, a step at a time", () => {
  it("are all of them, in order, each step doing what it asks", () => {
    let [all, freed] = [0, 0];
    for (const cube of cubes) for (const method of ["layers", "pairs"] as const) for (const { now, moves, task, stage } of pieces(cube, method)) {
      const legs = legsOf(now, moves, task, stage);
      if (!["White cross", "White corners", "First two layers"].includes(stage)) { expect(legs).toEqual([]); continue; }
      all++;
      if (!legs.length) { freed++; continue; }
      expect(legs.flatMap((l) => l.moves)).toEqual(moves);
      const mine = task.find[0]!;
      let at = now;
      for (const l of legs) {
        at = applyMoves(at, l.moves);
        const corner = pieceOf(at, mine);
        const white = SPOTS[corner.find((i) => at[i] === "U")!]!.face;
        if (l.step === 0 && stage !== "White cross") expect(stepsFor(stage, task)!.steps[0]).toBe(`Hold ${COLOUR[at[22] as Face]} in front and ${COLOUR[at[13] as Face]} on the right.`);
        if (stage === "White cross" && l.step === 0) expect([white, SPOTS[corner[0]!]!.at[1]]).toEqual(["U", 1]);
        if (stage === "White cross" && l.step === 2) expect(l.moves).toHaveLength(1);
        if (l.step === 2) for (const want of task.find) expect(settled(at, pieceOf(at, want))).toBe(true);
        if (stage === "First two layers" && l.step === 2) expect(l.moves).toHaveLength(3);
        // Ready is only ever one of the two ways the lesson shows.
        if (stage === "First two layers" && l.step === 1 && !touch(at, task.find[0]!, task.find[1]!)) expect([SPOTS[corner[0]!]!.at.join(), "FR".includes(white)]).toEqual(["1,1,1", true]);
        if (stage === "First two layers" && l.step === 1) for (const want of task.find) expect(SPOTS[pieceOf(at, want)[0]!]!.at[1]).toBe(1);
      }
    }
    // Only the ones that start stuck in the wrong gap.
    expect(freed / all).toBeLessThan(0.2);
  });
  it("tells the truth about how many goes a corner takes, by where its white is", () => {
    const goes = new Set<string>();
    for (const cube of cubes) for (const { now, moves, task, stage } of pieces(cube, "layers")) {
      if (stage !== "White corners") continue;
      const legs = legsOf(now, moves, task, stage);
      if (!legs.length) continue;
      const last = legs.at(-1)!;
      const at = applyMoves(now, moves.slice(0, moves.length - last.moves.length));
      const c = pieceOf(at, task.find[0]!);
      // One freed from the bottom starts with the same four turns, so it isn't above its gap yet.
      if (SPOTS[c[0]!]!.at.join() !== "1,1,1") continue;
      goes.add(`${SPOTS[c.find((i) => at[i] === "U")!]!.face}${last.moves.length / 4}`);
    }
    expect([...goes].sort()).toEqual(["F5", "R1", "U3"]);
  });
});

describe("which side opens the gap", () => {
  it("is the one the hint says, for every pair that's ready", () => {
    let [apart, touching] = [0, 0];
    for (const cube of cubes) for (const { now, moves, task, stage } of pieces(cube, "pairs")) {
      if (stage !== "First two layers" || !legsOf(now, moves, task, stage).length) continue;
      const last = moves.slice(-3);
      const at = applyMoves(now, moves.slice(0, -3));
      const [corner, edge] = task.find as [string[], string[]];
      const spots = pieceOf(at, corner);
      const [leg] = legsOf(at, last, task, stage);
      expect(leg!.step).toBe(2);
      if (touch(at, corner, edge)) { touching++; expect(leg!.hint).toContain("on top of them"); expect(at[spots.find((i) => i < 9)!]).toBe(at[last[0] === "R" ? 22 : 13]); }
      else { apart++; expect(leg!.hint).toContain("white is facing"); expect(SPOTS[spots.find((i) => at[i] === "U")!]!.face).toBe(last[0]![0]); }
    }
    expect(Math.min(apart, touching)).toBeGreaterThan(20);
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
    expect(introFor("White cross", first!.now, first!.task)[0]!.say).toContain("Three of your four");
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
