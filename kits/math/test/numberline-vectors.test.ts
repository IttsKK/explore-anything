import { matchProperty } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import math, { numberline, vectors } from "../src/manifest.ts";
import { numberStride, sideAwayFromJumps } from "../src/numberline/draw.ts";
import { angleOf, gridLines, measure, transform } from "../src/vectors/measure.ts";

describe("numberline", () => {
  it("has a predictable answer and a revealing action", () => {
    expect(matchProperty(numberline, "answer")?.predictable).toBe(true);
    expect(numberline.actions?.reveal?.reveals).toBe(true);
    expect(numberline.state.parse({}).revealed).toBe(false);
  });

  it("puts a marker's label outside any jump arc that touches it", () => {
    const state = numberline.state.parse({ range: [-5, 5], step: 1, jumps: [{ from: 1, by: 3 }, { from: -1, by: -2 }] });
    expect(sideAwayFromJumps(state, 1)).toBe(-1);
    expect(sideAwayFromJumps(state, 4)).toBe(1);
    expect(sideAwayFromJumps(state, -1)).toBe(1);
    expect(sideAwayFromJumps(state, -3)).toBe(-1);
    expect(sideAwayFromJumps(state, 2)).toBe(0);
  });

  it("numbers every tick when they fit, else every 2nd, 5th or 10th", () => {
    expect(numberStride(30, 12)).toBe(1);
    expect(numberStride(17, 20)).toBe(2);
    expect(numberStride(9, 22)).toBe(5);
    expect(numberStride(3, 25)).toBe(20);
  });

  it("refuses absurd tick counts", () => {
    expect(numberline.state.safeParse({ range: [0, 1000], step: 1 }).success).toBe(false);
  });
});

describe("vectors", () => {
  it("measures components, length, angle, sum and determinant", () => {
    const state = vectors.state.parse({ ...vectors.example, matrix: { a: 2, b: 1, c: 0, d: 1 } });
    const v = measure(state);
    expect(v["vectors.u.length"]).toBeCloseTo(Math.hypot(3, 1));
    expect(v["sum.x"]).toBe(4);
    expect(v["matrix.det"]).toBe(2);
    expect(angleOf(0, -1)).toBeCloseTo(270);
  });

  it("has 2(2n+1) grid lines, carried along by the matrix", () => {
    expect(gridLines(2)).toHaveLength(10);
    expect(transform({ a: 2, b: 1, c: 0, d: 1 }, [1, 1])).toEqual([3, 1]);
  });
});

describe("kit", () => {
  it("lists five components with versions and examples that parse", () => {
    expect(math.version).toBe("0.1.0");
    expect(math.components.map((c) => c.type)).toEqual(["plot", "market", "geometry", "numberline", "vectors"]);
    for (const c of math.components) expect(c.state.safeParse(c.example).success).toBe(true);
  });
});
