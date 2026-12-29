import { describe, expect, it } from "vitest";
import { applyMoves, isSolved } from "../src/model/cube.ts";
import { caseFor, F2L, f2lCases, finished, HOME, pieceNamed, SHAPES, shapeCases, shapeOf, spotting, TOPICS, type Ask, type Got } from "../src/model/drill.ts";
import { pieceOf } from "../src/model/task.ts";

const ask = (a: Partial<Ask>): Ask => ({ topic: "f2l", cases: [], seed: 7, redo: [], ...a });

describe("cases to practise", () => {
  it("has the 41 F2L cases, all different, a few turns from a finished cube", () => {
    const all = f2lCases();
    expect(all).toHaveLength(41);
    expect(new Set(all.map((c) => applyMoves(HOME, c.setup))).size).toBe(41);
    expect(new Set(all.map((c) => c.sort))).toEqual(new Set(Object.keys(F2L)));
    for (const c of all) {
      const from = applyMoves(HOME, c.setup);
      expect(finished(from, c), c.id).toBe(false);
      expect(isSolved(applyMoves(from, c.solve)), c.id).toBe(true);
    }
  });
  it("knows the shapes of the yellow cross, held however they come", () => {
    expect(new Set(shapeCases().map((c) => c.sort))).toEqual(new Set(Object.keys(SHAPES)));
    for (const c of shapeCases()) {
      const from = applyMoves(HOME, c.setup);
      expect(shapeOf(from)).toBe(c.sort);
      expect(finished(applyMoves(from, c.solve), c)).toBe(true);
    }
  });
  it("sets every topic up unfinished, with turns that finish it", () => {
    for (const topic of TOPICS) for (let round = 0; round < 8; round++) {
      const c = caseFor(ask({ topic }), round, []);
      const from = applyMoves(HOME, c.setup);
      expect(finished(from, c), c.id).toBe(false);
      expect(finished(applyMoves(from, c.solve), c), c.id).toBe(true);
    }
  });
  it("asks only for what was asked for, and brings back one they were shown", () => {
    const a = ask({ cases: ["clash"] });
    const got: Got[] = [];
    for (let i = 0; i < 6; i++) { const c = caseFor(a, i, got); expect(c.sort).toBe("clash"); got.push({ id: c.id, name: c.name, how: i === 2 ? "shown" : "own", secs: 1 }); }
    expect(got[4]!.id).toBe(got[2]!.id);
  });
  it("finds a partner that's there to be found", () => {
    for (let i = 0; i < 40; i++) { const q = spotting(i); expect(pieceOf(q.cube, q.edge)).toBeTruthy(); expect(pieceOf(q.cube, q.corner).some((s) => s < 27)).toBe(true); }
    expect(pieceNamed("white yellow")).toBeUndefined();
    expect(pieceNamed("white, green and orange")).toHaveLength(3);
  });
});
