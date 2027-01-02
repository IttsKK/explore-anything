import { describe, expect, it } from "vitest";
import { applyMove, applyMoves, CORNERS, EDGES, inverse, isSolved, parseMoves, problem, same, SOLVED, tidy, UNKNOWN, type Cube } from "../src/model/cube.ts";
import { learn, STAGES, stagesOf } from "../src/model/learn.ts";
import { joined } from "../src/model/pairs.ts";
import { reached, spotsOf } from "../src/model/task.ts";
import { PATTERNS, TECHNIQUES } from "../src/model/library.ts";
import { between, plan } from "../src/model/plan.ts";
import { say, sayOn } from "../src/model/words.ts";
import Reference from "cubejs";

let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const FACE = ["U", "R", "F", "D", "L", "B"].flatMap((f) => [f, f + "'", f + "2"]);
const ALL = [...FACE, "M", "E'", "S", "r", "u'", "f2", "l", "d", "b", "x", "y'", "z2"];
const scramble = (from = FACE, n = 25) => Array.from({ length: n }, () => from[Math.floor(random() * from.length)]!);
const put = (cube: Cube, at: number[], from: number[]) => { const c = [...cube]; at.forEach((i, k) => (c[i] = cube[from[k]!]!)); return c.join(""); };

describe("cube model", () => {
  it("turns like an independent cube does", () => {
    for (let i = 0; i < 40; i++) {
      const moves = scramble();
      const other = new (Reference as unknown as new () => { move(m: string): void; asString(): string })();
      other.move(moves.join(" "));
      expect(applyMoves(SOLVED, moves)).toBe(other.asString());
    }
  });
  it("undoes every move, and four quarters are none", () => {
    for (const m of ALL) {
      expect(applyMoves(SOLVED, [m, ...inverse([m])])).toBe(SOLVED);
      expect(applyMoves(SOLVED, [m, m, m, m])).toBe(SOLVED);
    }
    expect(applyMoves(SOLVED, parseMoves("(R U R' U')6".replace("6", " ").repeat(6)))).toBe(SOLVED);
  });
  it("reads the ways people write moves, and says what isn't one", () => {
    expect(parseMoves("Rw U2' (F’ B2) x")).toEqual(["r", "U2", "F'", "B2", "x"]);
    expect(() => parseMoves("R Q")).toThrow(/"Q" isn't a cube move/);
    expect(tidy(["U", "U", "R", "R'", "U"])).toEqual(["U'"]);
  });
  it("knows a real cube from an impossible one, however it's held", () => {
    for (let i = 0; i < 60; i++) expect(problem(applyMoves(SOLVED, scramble(ALL)))).toBeUndefined();
    const c = applyMoves(SOLVED, scramble());
    const [corner, edge] = [CORNERS[3]!, EDGES[5]!];
    expect(problem(put(c, corner, [corner[1]!, corner[2]!, corner[0]!]))).toMatch(/twisted/);
    expect(problem(put(c, edge, [edge[1]!, edge[0]!]))).toMatch(/flipped/);
    expect(problem(put(put(c, EDGES[0]!, EDGES[1]!), EDGES[1]!, EDGES[1]!))).toBeDefined();
    expect(problem(UNKNOWN)).toMatch(/no colour/);
  });
});

describe("solving", () => {
  it("the beginner method solves any cube, held any way, and each part keeps what's done", () => {
    let longest = 0;
    let total = 0;
    for (let i = 0; i < 250; i++) {
      const start = applyMoves(SOLVED, scramble(ALL, 30));
      const parts = learn(start);
      const moves = parts.flatMap((p) => p.moves);
      expect(isSolved(applyMoves(start, moves))).toBe(true);
      const stages = parts.map((p) => p.stage ?? 0);
      expect(stages).toEqual([...stages].sort((a, b) => a - b));
      for (const p of parts) { expect(p.why.length).toBeLessThan(260); expect(p.title).not.toMatch(/undefined/); expect(p.why).not.toMatch(/undefined/); }
      longest = Math.max(longest, moves.length);
      total += moves.length;
    }
    expect(STAGES).toHaveLength(7);
    // Always the way it's taught, not the shortest: a learner repeats what they were shown.
    expect(total / 250).toBeLessThan(170);
    expect(longest).toBeLessThan(230);
  });
  it("in pairs (F2L) solves any cube too, in fewer turns, and says truly when a pair moves as one", () => {
    let total = 0;
    for (let i = 0; i < 250; i++) {
      const start = applyMoves(SOLVED, scramble(ALL, 30));
      const parts = learn(start, "pairs");
      const moves = parts.flatMap((p) => p.moves);
      expect(isSolved(applyMoves(start, moves))).toBe(true);
      const stages = parts.map((p) => p.stage ?? 0);
      expect(stages).toEqual([...stages].sort((a, b) => a - b));
      expect(Math.max(...stages)).toBeLessThanOrEqual(stagesOf("pairs").length);
      let cube = start;
      for (const p of parts) {
        if (p.why.startsWith("The corner and the edge are side by side")) expect(joined(cube)).toBe(true);
        if (p.why.startsWith("Watch them meet")) { expect(joined(cube)).toBe(false); expect(joined(applyMove(cube, p.moves[0]!))).toBe(true); }
        cube = applyMoves(cube, p.moves);
      }
      total += moves.length;
    }
    expect(total / 250).toBeLessThan(120);
  });
  it("each task isn't done before its turns and is after them, however the cube is held", () => {
    for (let i = 0; i < 120; i++) for (const method of ["layers", "pairs"] as const) {
      let cube = applyMoves(SOLVED, scramble(ALL, 30));
      const parts = learn(cube, method);
      parts.forEach((p, k) => {
        if (p.stage) {
          expect(p.task).toBeDefined();
          expect(p.task!.say.length).toBeLessThan(310);
          expect(reached(cube, p.task!)).toBe(false);
          for (const want of p.task!.find) expect(spotsOf(cube, want)).toHaveLength(want.length);
        }
        cube = applyMoves(cube, p.moves);
        if (p.task && parts[k + 1]?.task !== p.task) { expect(reached(cube, p.task)).toBe(true); expect(reached(applyMoves(cube, ["x", "y'"]), p.task)).toBe(true); }
      });
    }
  });
  it("the last layer's directions work the way they're told", () => {
    const top = ["", "U", "U2", "U'"].map((u) => u.split(" ").filter(Boolean));
    for (let i = 0; i < 120; i++) {
      let cube = applyMoves(SOLVED, scramble(ALL, 30));
      for (const p of learn(cube)) {
        const { task, stage } = p;
        const alg = parseMoves(task?.pattern ?? "");
        const spin = ["", "y", "y2", "y'"].map((y) => y.split(" ").filter(Boolean));
        const home = (c: Cube, places: number[][]) => places.every((at) => at.every((s) => c[s] === c[((s / 9) | 0) * 9 + 4]));
        const edge = (x: number, z: number) => EDGES.find((e) => e.some((s) => s === (z ? (z > 0 ? 7 : 1) : x > 0 ? 5 : 3)))!;
        if (stage === 5 && !top.some((u) => reached(applyMoves(cube, u), task!))) {
          // Matching neighbours at the back and right, and once through finishes it; or there are only opposite ones.
          const ready = spin.flatMap((y) => top.map((u) => applyMoves(cube, [...y, ...u]))).find((c) => home(c, [edge(0, -1), edge(1, 0)]));
          const go = (c: Cube) => top.some((u) => reached(applyMoves(c, [...alg, ...u]), task!));
          if (ready) expect(go(ready)).toBe(true);
          else { const once = applyMoves(cube, alg); expect(spin.flatMap((y) => top.map((u) => applyMoves(once, [...y, ...u]))).filter((c) => home(c, [edge(0, -1), edge(1, 0)])).some(go)).toBe(true); }
        }
        if (stage === 6) {
          const placed = (c: Cube) => { const at = CORNERS.find((k) => k.includes(8))!; const mids = at.map((s) => c[((s / 9) | 0) * 9 + 4]!); return at.every((s) => mids.includes(c[s]!)); };
          const works = (c: Cube) => reached(applyMoves(c, alg), task!) || reached(applyMoves(c, [...alg, ...alg]), task!);
          const ready = spin.map((y) => applyMoves(cube, y)).find(placed);
          if (ready) expect(works(ready)).toBe(true);
          else expect(spin.map((y) => applyMoves(applyMoves(cube, alg), y)).filter(placed).some(works)).toBe(true);
        }
        cube = applyMoves(cube, p.moves);
      }
    }
  });
  it("the quick way is at most 22 turns, held any way", async () => {
    for (let i = 0; i < 12; i++) {
      const start = applyMoves(SOLVED, scramble(ALL));
      const [part] = await plan(start, { kind: "quick" });
      expect(part!.moves.length).toBeLessThanOrEqual(22);
      expect(isSolved(applyMoves(start, part!.moves))).toBe(true);
    }
    expect(await plan(SOLVED, { kind: "quick" })).toEqual([]);
  }, 30000);
  it("a cube a few turns away takes only those few", async () => {
    for (const turns of ["U", "R U", "R U R' F2", "R U F' L D2 B"]) {
      const moves = parseMoves(turns);
      const way = await between(applyMoves(SOLVED, inverse(moves)), SOLVED);
      expect(way.length).toBe(moves.length);
      expect(isSolved(applyMoves(applyMoves(SOLVED, inverse(moves)), way))).toBe(true);
    }
  });
  it("goes from any cube to any other", async () => {
    for (let i = 0; i < 6; i++) {
      const [a, b] = [applyMoves(SOLVED, scramble(ALL)), applyMoves(SOLVED, scramble(ALL))];
      expect(same(applyMoves(a, await between(a, b)), b)).toBe(true);
    }
  }, 30000);
  it("makes every pattern straight from a scrambled cube", async () => {
    for (const { name, moves } of Object.values(PATTERNS)) {
      const target = applyMoves(SOLVED, parseMoves(moves));
      expect(problem(target), name).toBeUndefined();
      const start = applyMoves(SOLVED, scramble());
      const parts = await plan(start, { kind: "pattern", name, moves: parseMoves(moves) });
      expect(same(applyMoves(start, parts.flatMap((p) => p.moves)), target), name).toBe(true);
    }
  });
  it("gets any cube ready for a technique, which then finishes it", async () => {
    for (const t of Object.values(TECHNIQUES)) for (const from of ["ready", "solved"] as const) {
      const start = applyMoves(SOLVED, scramble(ALL));
      const parts = await plan(start, { kind: "technique", name: t.name, why: t.why, top: "D", front: "F", from, parts: [{ title: t.name, why: t.why, moves: parseMoves(t.moves) }] });
      const ready = applyMoves(start, parts.slice(0, -1).flatMap((p) => p.moves));
      expect(ready[4], "yellow up").toBe("D");
      if (from === "ready") expect(isSolved(applyMoves(ready, parseMoves(t.moves))), t.name).toBe(true);
      else expect(isSolved(ready)).toBe(true);
    }
  });
  it("has patterns that look like what they're called", () => {
    const made = (id: string) => applyMoves(SOLVED, parseMoves(PATTERNS[id]!.moves));
    const face = (c: Cube, f: number) => c.slice(f * 9, f * 9 + 9);
    for (let f = 0; f < 6; f++) {
      expect(face(made("checkerboard"), f)).toMatch(/^(.)(?!\1)(.)\1\2\1\2\1\2\1$/);
      expect(face(made("dots"), f)).toMatch(/^(.)\1{3}(?!\1).\1{4}$/);
      expect(face(made("crosses"), f)).toMatch(/^(.)(?!\1)(.)\1\2\2\2\1\2\1$/);
      expect(face(made("cubeInCube"), f)).toMatch(/^(.)(.)(.)(.)(.)(.)(.)(.)(.)$/);
    }
    const flipped = made("superflip");
    for (const at of EDGES) expect(at.map((i) => flipped[i])).toEqual([...at].reverse().map((i) => SOLVED[i]));
    for (const at of CORNERS) expect(at.map((i) => flipped[i])).toEqual(at.map((i) => SOLVED[i]));
  });
  it("sune only touches the top layer", () => {
    const c = applyMoves(SOLVED, parseMoves(TECHNIQUES.sune!.moves));
    expect(c.slice(27, 36)).toBe(SOLVED.slice(27, 36));
    for (const f of [1, 2, 4, 5]) expect(c.slice(f * 9 + 3, f * 9 + 9)).toBe(SOLVED.slice(f * 9 + 3, f * 9 + 9));
    expect(applyMove(SOLVED, "R")).not.toBe(SOLVED);
    expect(say("U'")).toBe("Top to the right");
    // Turning all of it says what they'll see after. Solved, held white up, green in front.
    expect(sayOn("y2", SOLVED)).toBe("Turn the whole cube halfway round, so blue faces you");
    expect(sayOn("y", SOLVED)).toBe("Turn the whole cube to the left, so red faces you");
    expect(sayOn("x", SOLVED)).toBe("Tip the whole cube back, so yellow faces you");
    expect(sayOn("z", SOLVED)).toBe("Roll the whole cube to the right, so orange is on top");
    expect(sayOn("R", SOLVED)).toBe("Right side up");
  });
});
