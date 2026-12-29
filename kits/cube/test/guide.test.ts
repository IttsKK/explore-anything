import { describe, expect, it } from "vitest";
import { aimOf, endOf, givenStart, goalOf, holding, planFor, planOf, scramble } from "../src/guide/goal.ts";
import { guide } from "../src/guide/spec.ts";
import { applyMove, applyMoves, isSolved, SOLVED } from "../src/model/cube.ts";
import { TECHNIQUES } from "../src/model/library.ts";
import { reached } from "../src/model/task.ts";
import { nameOf } from "../src/stage/hand.ts";

const state = (s: object) => guide.state.parse(s) as Parameters<typeof goalOf>[0];

describe("the guide's state", () => {
  it("says what's wrong with a start or a goal that can't work", () => {
    const issue = (s: object) => guide.state.safeParse(s).error?.issues.map((i) => i.message).join(" ") ?? "";
    expect(issue({ goal: "pattern" })).toMatch(/Pick a pattern/);
    expect(issue({ goal: "technique" })).toMatch(/Pick a technique/);
    expect(issue({ start: "R Q" })).toMatch(/"Q" isn't a cube move/);
    expect(issue({ goal: "technique", technique: "sune", top: "white", front: "yellow" })).toMatch(/opposite sides/);
    expect(issue({})).toBe("");
  });
});

describe("the plan", () => {
  it("solves a cube the lesson gives, held yellow up", async () => {
    for (const goal of ["learn", "solve"]) {
      const s = state({ goal, start: "R U2 F' L D2 B R' U F2 L'" });
      const from = givenStart(s)!;
      const turns = (await planFor(s, from)).flatMap((p) => p.moves);
      expect(isSolved(applyMoves(from, turns))).toBe(true);
      expect(from[4]).toBe(goal === "learn" ? "D" : "U");
    }
  }, 30000);
  it("starts a lesson's own cube where the technique finishes it", async () => {
    const s = state({ goal: "technique", technique: "tPerm", start: "solved" });
    const parts = await planFor(s, givenStart(s)!);
    expect(parts.map((p) => p.title)).toEqual(["T-perm"]);
    expect(isSolved(applyMoves(givenStart(s)!, parts[0]!.moves))).toBe(true);
  }, 30000);
  it("forgets the place kept for another step's plan", () => {
    const s = state({ goal: "learn", start: "solved", cube: applyMove(SOLVED, "R"), at: 3, of: "another" });
    expect(givenStart(s)).not.toBe(s.cube);
    expect(givenStart({ ...s, of: planOf(s) })).toBe(s.cube);
  });
  it("brings any cube to where a technique finishes it", async () => {
    for (const technique of Object.keys(TECHNIQUES)) {
      const from = holding(applyMoves(SOLVED, scramble()), { top: "D", front: "F" });
      const turns = (await planFor(state({ goal: "technique", technique }), from)).flatMap((p) => p.moves);
      expect(isSolved(applyMoves(from, turns))).toBe(true);
    }
  }, 30000);
});

describe("doing it their own way", () => {
  it("moves on to where the task ends, and shows only what should be home by then", async () => {
    const s = state({ goal: "learn", start: "R U2 F' L D2 B R' U F2 L'" });
    const cube = givenStart(s)!;
    const parts = await planFor(s, cube);
    let last = 0;
    for (const task of new Set(parts.flatMap((p) => p.task ?? []))) {
      const at = endOf({ cube, parts }, task);
      expect(at).toBeGreaterThan(last);
      last = at;
      const now = applyMoves(cube, parts.flatMap((p) => p.moves).slice(0, at));
      expect(reached(now, task)).toBe(true);
      const aim = aimOf({ cube, parts }, task);
      expect([aim[4], aim[22]]).toEqual(["D", "F"]);
      if (task.also !== "placed") expect([...aim].filter((c) => c !== "?").length).toBeGreaterThanOrEqual(6 + 2 * task.home.length);
    }
    expect(last).toBe(parts.flatMap((p) => p.moves).length);
  }, 30000);
});

it("names a turn made by hand the way it's written", () => {
  for (const m of ["R", "L", "U", "D", "F", "B", "M", "E", "S"].flatMap((f) => [f, f + "'"])) {
    const made = applyMove(SOLVED, m);
    const axis = { R: 0, L: 0, M: 0, U: 1, D: 1, E: 1, F: 2, B: 2, S: 2 }[m[0]!] as 0 | 1 | 2;
    const layer = { R: 1, U: 1, F: 1, M: 0, E: 0, S: 0 }[m[0]!] ?? -1;
    const names = [1, -1].map((q) => nameOf(axis, layer, q)!);
    expect(names).toContain(m);
    expect(names.filter((n) => applyMove(SOLVED, n) === made)).toEqual([m]);
  }
});
