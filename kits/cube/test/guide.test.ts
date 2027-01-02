import { describe, expect, it } from "vitest";
import { aimOf, endOf, gateOf, givenStart, goalOf, holding, holdOf, knownAs, knownFirst, planFor, planOf, practiceCube, scramble } from "../src/guide/goal.ts";
import { guide, type GuideState } from "../src/guide/spec.ts";
import { applyMove, applyMoves, isSolved, SOLVED } from "../src/model/cube.ts";
import { learn } from "../src/model/learn.ts";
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

describe("starting where they are", () => {
  const MIXED = "FDDLUUURDLRLLRBLLRRDFBFFRDFBLUDDBBRBRUFFLULBDBFDRBUUFU";
  const parse = (x: object) => guide.state.parse(x) as GuideState;
  const held = (s: GuideState) => holding(MIXED, holdOf(s));
  it("a stage they know is done their own way, then the lesson starts at the next", async () => {
    const s = parse({ goal: "learn", method: "pairs", know: ["White cross"] });
    const parts = await planFor(s, held(s));
    expect(gateOf(s, parts, 0, "White cross")).toMatchObject({ to: "scan", main: "Done, scan it" });
    expect(gateOf(s, parts, 0, "First two layers")).toBeUndefined();
    expect(gateOf(parse({ goal: "learn", method: "pairs" }), parts, 0, "White cross")).toBeUndefined();
    // A practice cube comes with it done: the first thing taught is a pair.
    for (let n = 0; n < 20; n++) expect(learn(practiceCube(s), "pairs")[0]!.stage).toBeGreaterThan(1);
  });
  it("only stages from the first on can be known", () => {
    expect(knownFirst(parse({ goal: "learn", know: ["White corners"] }))).toEqual([]);
    expect(knownFirst(parse({ goal: "learn", know: ["White corners", "White cross"] }))).toEqual(["White cross", "White corners"]);
  });
  it("says what to have done the way cubers do", () => {
    const as = (method: string, know: string[]) => knownAs(parse({ goal: "learn", method, know }));
    expect(as("pairs", ["White cross"])).toBe("the white cross");
    expect(as("layers", ["White cross", "White corners", "Middle layer"])).toBe("the first two layers");
    expect(as("layers", ["White cross", "White corners", "Middle layer", "Yellow cross"])).toBe('every step before "Match the edges"');
  });
  it("a long way to where a technique starts is asked about, a short one isn't", async () => {
    const s = parse({ goal: "technique", technique: "sune" });
    const parts = await planFor(s, held(s));
    expect(gateOf(s, parts, 0, "")).toMatchObject({ to: "screen", title: `Yours is ${parts[0]!.moves.length} turns away` });
    expect(gateOf(s, parts, 1, "")).toBeUndefined();
    // One turn short of where sune starts.
    const near = await planFor(s, applyMoves(givenStart(parse({ goal: "technique", technique: "sune", from: "ready", start: "solved" }))!, ["U"]));
    expect(gateOf(s, near, 0, "")).toBeUndefined();
  });
  it("lessons saved before this keep their place", () => {
    const { know, ...old } = parse({ goal: "learn" });
    expect(planOf(old as GuideState)).toBe(planOf(parse({ goal: "learn" })));
  });
});

