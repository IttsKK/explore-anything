import { describe, expect, it } from "vitest";
import { scramble } from "../src/guide/goal.ts";
import { applyMove, applyMoves, COLOUR, holdFor, isSolved, parseMoves, SOLVED, SPOTS, type Cube, type Face } from "../src/model/cube.ts";
import { learn, stagesOf } from "../src/model/learn.ts";
import { joined } from "../src/model/pairs.ts";
import { explain } from "../src/model/explain.ts";
import { away, pieceOf, settled } from "../src/model/task.ts";
import { held } from "../src/model/steps.ts";
import { introFor, lessonFor } from "../src/model/teach.ts";

const HOME = applyMoves(SOLVED, holdFor(SOLVED, "D", "F"));
const stages = [...new Set([...stagesOf("layers"), ...stagesOf("pairs")])];

describe("what's shown before a stage", () => {
  it.each(stages)("%s: starts undone, each step follows the one before, and it ends at the goal", (stage) => {
    const beats = lessonFor(stage);
    expect(beats.length).toBeGreaterThan(3);
    const end = beats[0]!.cube;
    // The goal is a real cube with some squares left out.
    [...end].forEach((c, i) => { if (c !== "?") expect(c).toBe(HOME[i]); });
    let running: string | undefined;
    for (const b of beats) {
      if (b.moves.length) { expect(b.cube).toBe(running); running = applyMoves(b.cube, b.moves); } else { if (running) expect(running).toBe(end); running = b.cube; }
      if (b.find) expect(b.find.length).toBeGreaterThan(1);
    }
    expect(running).toBe(end);
    expect(beats.some((b) => !b.moves.length && b.cube !== end)).toBe(true);
  });
  const start = (stage: string) => { const b = lessonFor(stage); const i = b.findIndex((x) => x.moves.length); return applyMoves(HOME, b.slice(i).flatMap((x) => x.moves).reverse().map((m) => (m.endsWith("2") ? m : m.endsWith("'") ? m[0]! : `${m}'`))); };
  it("uses the turns the stage itself uses, on a cube at that stage", () => {
    for (const stage of ["Middle layer", "Yellow cross", "Match the edges", "Place the corners", "Turn the corners"]) {
      const from = start(stage);
      const mine = learn(from).filter((p) => p.stage);
      expect(stagesOf("layers")[mine[0]!.stage! - 1], stage).toBe(stage);
      if (stage === "Middle layer" || stage === "Yellow cross" || stage === "Place the corners") expect(mine[0]!.moves.join(" ")).toContain(lessonFor(stage).flatMap((b) => b.moves).join(" "));
    }
  });
  it("tells the truth about what each picture shows", () => {
    // Match the edges: the back and right ones already match.
    const cube = start("Match the edges");
    const side = (x: number, z: number) => SPOTS.findIndex((s) => s.at.join() === [x, 1, z].join() && s.out[1] === 0);
    expect([side(1, 0), side(0, -1), side(-1, 0), side(0, 1)].map((i) => cube[i] === HOME[i])).toEqual([true, true, false, false]);
    // Place the corners: the front right one is right already, the other three aren't home.
    const corners = start("Place the corners");
    const at = (x: number, z: number) => SPOTS.flatMap((s, i) => (s.at.join() === [x, 1, z].join() ? [corners[i]!] : [])).sort().join("");
    const want = (x: number, z: number) => SPOTS.flatMap((s, i) => (s.at.join() === [x, 1, z].join() ? [HOME[i]!] : [])).sort().join("");
    expect([[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, z]) => at(x!, z!) === want(x!, z!))).toEqual([true, false, false, false]);
    // Turn the corners: only two need it.
    expect([...start("Turn the corners")].filter((c, i) => c !== HOME[i]).length).toBe(6);
    // First two layers: touching after the first step, not before.
    const pair = start("First two layers");
    expect([joined(pair), joined(applyMoves(pair, parseMoves("R U' R'")))]).toEqual([false, true]);
    expect(isSolved(HOME)).toBe(true);
  });
});

const USERS = "FDDLUUURDLRLLRBLLRRDFBFFRDFBLUDDBBRBRUFFLULBDBFDRBUUFU";
/** Goes through a whole solve the way the window does, a task at a time. */
function* walk(cube: Cube, method: "layers" | "pairs") {
  let now = applyMoves(cube, holdFor(cube, "D", "F"));
  for (const p of learn(now, method)) for (const [k, move] of p.moves.entries()) { yield { now, p, k, move }; now = applyMove(now, move); }
}
describe("doing the first piece together", () => {
  const cubes = [USERS, ...Array.from({ length: 60 }, () => applyMoves(SOLVED, scramble()))];
  it("shows the piece where it really is on their own cube, with every square of it in view", () => {
    for (const cube of cubes) for (const method of ["layers", "pairs"] as const) {
      let stage = 0;
      for (const { now, p } of walk(cube, method)) {
        if (!p.stage || p.stage === stage) continue;
        stage = p.stage;
        const beats = introFor(stagesOf(method)[stage - 1]!, now, p.task!);
        expect(beats[0]!.moves).toEqual([]);
        const steps = beats.findIndex((b) => b.how);
        expect(beats[steps]!.how!.steps).toHaveLength(3);
        // Both ways a pair can be ready end with the two of them home.
        for (const b of beats.filter((x) => x.moves.length)) expect(b.find!.every((i) => b.cube[i] !== "?") && [...applyMoves(b.cube, b.moves)].every((c, i) => c === "?" || c === HOME[i])).toBe(true);
        if (!p.task!.find.length) { expect(beats.length).toBe(2); continue; }
        const mine = beats[steps + 1]!;
        expect(mine.cube).toBe(now);
        expect(mine.find!.map((i) => now[i]).sort()).toEqual(p.task!.find.flat().sort());
        const corner = mine.find!.slice(0, p.task!.find[0]!.length);
        const seen = { 0: "FR", [-1]: "RB", 1: "LF", 2: "BL" }[mine.round ?? 0]! + (mine.under ? "D" : "U");
        for (const i of corner) expect(seen).toContain(SPOTS[i]!.face);
        // Turned to show it, the picture always comes back, and says so: left turned, they'd turn their own cube to match.
        expect([Boolean(mine.peek), mine.say.includes("then turns back")]).toEqual([Boolean(mine.under || mine.round), Boolean(mine.under || mine.round)]);
        for (const c of p.task!.find.flat()) expect(mine.say.toLowerCase()).toContain(COLOUR[c as Face]);
      }
    }
  });
  it("says what each turn does to that piece, and only says it's in when it is", () => {
    for (const cube of cubes) for (const { now, p, move } of walk(cube, "layers")) {
      const said = p.task && explain(now, move, p.task, p.stage);
      if (p.stage !== 1 && p.stage !== 2) { expect(said).toBeUndefined(); continue; }
      const mine = p.task!.find[0]!;
      const next = applyMove(now, move);
      const at = pieceOf(next, mine);
      if ("xyz".includes(move[0]!)) continue;
      expect(said!.length).toBeGreaterThan(20);
      if (/white underneath|right way up|in its place\./.test(said!)) expect(settled(next, at), said).toBe(true);
      if (/twisted/.test(said!)) { expect(settled(next, at)).toBe(false); expect(SPOTS[at[0]!]!.at).toEqual([1, -1, 1]); }
      if (/up to the top|lifts the corner|round the top/.test(said!)) expect(SPOTS[at[0]!]!.at[1]).toBe(1);
      if (/(puts|The) (the )?rest of your cross/.test(said!)) expect(away(next, p.task!).filter((w) => w.join() !== mine.join()), said).toEqual([]);
      if (/comes back\.$/.test(said!)) expect(away(next, p.task!).length).toBeGreaterThan(0);
    }
  });
});

describe("the turns shown are the steps listed", () => {
  it("white edges go up to the top, white up, over their middle, then swing down", () => {
    for (let n = 0; n < 40; n++) {
      let now = applyMoves(SOLVED, scramble());
      for (const p of learn(now)) {
        if (p.stage === 1) {
          const [before, mine] = [applyMoves(now, p.moves.slice(0, -1)), p.task!.find[0]!];
          expect(p.moves.at(-1)).toMatch(/^[FRBL]2$/);
          const up = pieceOf(before, mine).find((i) => before[i] === "U")!;
          expect(up).toBeLessThan(9);
        }
        now = applyMoves(now, p.moves);
      }
    }
  });
  it("white corners are the four turns over and over, once they're above their gap", () => {
    for (let n = 0; n < 40; n++) for (const p of learn(applyMoves(SOLVED, scramble()))) {
      if (p.stage !== 2 || !p.task) continue;
      expect(p.moves.join(" ").replace(/( ?R U R' U')+$/, "").split(" ").filter((m) => m && !"yU".includes(m[0]!))).toEqual([]);
    }
  });
});
describe("which colour is held in front", () => {
  it("matches how the plan holds the cube for that corner", () => {
    for (let n = 0; n < 20; n++) {
      let now = applyMoves(SOLVED, scramble());
      for (const p of learn(now)) {
        now = applyMoves(now, p.moves);
        if (p.stage === 2 && p.title === p.task?.title) expect(held(p.task.find[0]!.filter((c) => c !== "U"))).toEqual([now[22], now[13]]);
      }
    }
  });
});
