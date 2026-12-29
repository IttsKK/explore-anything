import { matchProperty } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { plot } from "../src/manifest.ts";
import { areaValue } from "../src/plot/areas.ts";
import { bands, categoriesRoom } from "../src/shared/jsx/frame.ts";
import { cellAt } from "../src/plot/marks.ts";
import { bindCurves, bindFunctions, integral, labelX, limitToDomains, regionOutline, resolvePoints, riemann, riemannSum, sliderParams } from "../src/plot/math.ts";

describe("plot spec", () => {
  it("fills in display defaults", () => {
    expect(plot.display.parse({})).toEqual({ grid: true, axes: true, axisNumbers: true, labels: true, sliders: true, equalAxes: false });
  });

  it("accepts the example and resolves curve points", () => {
    const state = plot.state.parse(plot.example);
    const points = resolvePoints(state, bindFunctions(state));
    expect(points[0]).toMatchObject({ id: "P", x: 1.2 });
    expect(points[0]!.y).toBeCloseTo(1.44);
    expect(points[0]!.slope).toBeCloseTo(2.4, 4);
  });

  it("binds params into expressions", () => {
    const state = plot.state.parse({ functions: [{ expr: "a*sin(x)" }], params: { a: { value: 2, min: 0, max: 3 } } });
    expect(bindFunctions(state)[0]!(Math.PI / 2)).toBeCloseTo(2);
  });

  it("rejects bad expressions, unknown names and bad references with readable messages", () => {
    const bad = plot.state.safeParse({ functions: [{ expr: "b*x" }], params: { a: { value: 1, min: 0, max: 2 } } });
    expect(bad.success).toBe(false);
    expect(bad.error!.issues[0]!.message).toMatch(/"b" isn't defined/);
    expect(plot.state.safeParse({ functions: [{ expr: "x" }], points: [{ id: "P", x: 0, on: 3 }] }).success).toBe(false);
    expect(plot.state.safeParse({ functions: [{ expr: "x" }], points: [{ id: "P", x: 0, y: 1 }], tangents: [{ at: "P" }] }).success).toBe(false);
    expect(plot.state.safeParse({ params: { x: { value: 1, min: 0, max: 2 } } }).success).toBe(false);
    expect(plot.state.safeParse({ params: { a: { value: 5, min: 0, max: 2 } } }).success).toBe(false);
  });

  it("declares property and input patterns", () => {
    expect(matchProperty(plot, "points.P.slope")?.type).toBe("number");
    expect(matchProperty(plot, "params.a")?.type).toBe("number");
    expect(plot.inputs?.["params.*.value"]).toBeDefined();
  });

  it("takes optional named categories on either axis, leaving numeric plots as they were", () => {
    const grid = plot.state.parse({ xRange: [0, 2], yRange: [0, 2], xCategories: ["Government", "Private"], yCategories: ["Market", "Government"] });
    expect(grid.xCategories).toEqual(["Government", "Private"]);
    expect(grid.yCategories).toEqual(["Market", "Government"]);
    const numeric = plot.state.parse(plot.example);
    expect(numeric.xCategories).toBeUndefined();
    expect(numeric.yCategories).toBeUndefined();
    expect(plot.state.safeParse({ xCategories: ["Only one"] }).success).toBe(false);
    expect(plot.state.safeParse({ xCategories: ["a", "b", "c", "d", "e"] }).success).toBe(false);
    expect(plot.state.safeParse({ yCategories: ["A name far too long to fit", "b"] }).success).toBe(false);
  });

});

describe("category bands", () => {
  it("split the range evenly: dividers between, names at each middle", () => {
    expect(bands(2, [0, 2])).toEqual({ dividers: [1], centres: [0.5, 1.5] });
    expect(bands(3, [0, 3])).toEqual({ dividers: [1, 2], centres: [0.5, 1.5, 2.5] });
    expect(bands(2, [-5, 5])).toEqual({ dividers: [0], centres: [-2.5, 2.5] });
  });

  it("give each note the cell it sits in, and none on a numeric plot", () => {
    const grid = plot.state.parse({ xRange: [0, 2], yRange: [0, 2], xCategories: ["A", "B"], yCategories: ["C", "D"] });
    expect(cellAt(grid, { x: 1.5, y: 0.25 })).toEqual({ l: 1, r: 2, b: 0, t: 1 });
    expect(cellAt(grid, { x: 2, y: 2 })).toEqual({ l: 1, r: 2, b: 1, t: 2 });
    const column = plot.state.parse({ xRange: [0, 3], yRange: [0, 10], xCategories: ["L", "M", "H"] });
    expect(cellAt(column, { x: 0.5, y: 4 })).toEqual({ l: 0, r: 1, b: 0, t: 10 });
    expect(cellAt(plot.state.parse(plot.example), { x: 0, y: 0 })).toBeUndefined();
  });

  it("leave room for the longest y name", () => {
    expect(categoriesRoom(["Market", "Government"], 32)).toBeGreaterThan(categoriesRoom(["Yes", "No"], 32));
    expect(categoriesRoom(["No", "Yes"], 40)).toBe(40);
  });
});

describe("curve labels", () => {
  it("glide, never jump, as a slider shifts the curve out of view", () => {
    let last: { x: number; y: number } | undefined;
    for (let d = 3; d >= -3; d -= 0.01) {
      const f = (x: number) => 10 + d - x;
      const x = labelX(f, [0, 10], [0, 12]);
      const at = { x, y: f(x) };
      expect(at.y).toBeGreaterThanOrEqual(0);
      if (last) expect(Math.hypot(at.x - last.x, at.y - last.y)).toBeLessThan(0.05);
      last = at;
    }
  });

  it("sits on the visible stretch at the right of a curve that leaves and comes back", () => {
    const f = (x: number) => 3 * Math.sin(x);
    const x = labelX(f, [0, 10], [-2, 2]);
    expect(Math.abs(f(x))).toBeLessThanOrEqual(2);
    expect(x).toBeGreaterThan(8);
  });
});

describe("plot building blocks", () => {
  const ok = (state: unknown) => plot.state.safeParse(state).success;
  const issue = (state: unknown) => plot.state.safeParse(state).error?.issues[0]?.message;

  it("accepts areas under, between and beside curves, and checks what they point at", () => {
    const fns = [{ expr: "x^2" }, { expr: "x + 2" }];
    expect(ok({ functions: fns, areas: [{ fn: 0, from: 0, to: 2, showValue: true }, { between: [0, 1] }, { fn: 0, side: "above" }] })).toBe(true);
    expect(ok({ functions: fns, areas: [{ fn: 0, from: 0, to: 2, rects: 6, rule: "mid" }] })).toBe(true);
    expect(issue({ functions: fns, areas: [{ fn: 2 }] })).toMatch(/No function at index 2/);
    expect(issue({ functions: fns, areas: [{}] })).toMatch(/either 'fn' or 'between'/);
    expect(issue({ functions: fns, areas: [{ between: [0, 1], rects: 4 }] })).toMatch(/Rectangles go under one function/);
    expect(issue({ functions: fns, areas: [{ fn: 0, side: "above", showValue: true }] })).toMatch(/no finite area/);
    expect(plot.state.parse({ functions: fns, areas: [{ fn: 0 }] }).areas[0]).toMatchObject({ side: "axis", rule: "left", tone: "accent", showValue: false });
  });

  it("validates parametric and polar curves in t, with params", () => {
    const params = { a: { value: 2, min: 1, max: 3 } };
    expect(ok({ params, curves: [{ x: "a*cos(t)", y: "sin(t)" }, { r: "a*sin(3*t)", t: [0, 3.14] }] })).toBe(true);
    expect(issue({ curves: [{ x: "cos(t)", y: "b*t" }] })).toMatch(/"b" isn't defined/);
    expect(ok({ curves: [{ x: "cos(t)" }] })).toBe(false);
    expect(ok({ curves: [{ x: "cos(t)", y: "sin(t)", r: "1" }] })).toBe(false);
    // A live end may start where the curve starts: nothing drawn yet, not an error.
    expect(ok({ curves: [{ r: "t", t: [0, 0] }] })).toBe(true);
    const [circle, rose] = bindCurves(plot.state.parse({ params, curves: [{ x: "a*cos(t)", y: "a*sin(t)" }, { r: "a" }] }));
    expect(circle!.x(0)).toBeCloseTo(2);
    expect(rose!.y(Math.PI / 2)).toBeCloseTo(2);
  });

  it("takes scatter data, notes, traces and piecewise ends", () => {
    const points = Array.from({ length: 200 }, (_, i) => [i / 10, Math.sin(i / 10)]);
    expect(ok({ data: [{ points, label: "measured" }], notes: [{ x: 1, y: 2, text: "local max" }] })).toBe(true);
    expect(ok({ data: [{ points: [...points, [0, 0]] }] })).toBe(false);
    expect(plot.state.parse({ points: [{ id: "P", x: 0, y: 0 }] }).points[0]!.trace).toBe(false);
    expect(ok({ functions: [{ expr: "x", domain: [0, 2], ends: ["closed", "open"] }] })).toBe(true);
    expect(issue({ functions: [{ expr: "x", ends: ["closed", "open"] }] })).toMatch(/give the function one/);
  });

  it("cuts functions to their domains", () => {
    const state = plot.state.parse({ functions: [{ expr: "x", domain: [0, 2] }, { expr: "x" }] });
    const [piece, whole] = limitToDomains(state, bindFunctions(state));
    expect(piece!(1)).toBe(1);
    expect(piece!(2)).toBe(2);
    expect(piece!(2.01)).toBeNaN();
    expect(whole!(5)).toBe(5);
  });
});

describe("riemann rectangles", () => {
  const square = (x: number) => x * x;

  it("sample the curve at the left, right or middle of each bar", () => {
    expect(riemann(square, 0, 2, 2, "left")).toEqual([{ x0: 0, x1: 1, y: 0 }, { x0: 1, x1: 2, y: 1 }]);
    expect(riemann(square, 0, 2, 2, "right").map((b) => b.y)).toEqual([1, 4]);
    expect(riemann(square, 0, 2, 2, "mid").map((b) => b.y)).toEqual([0.25, 2.25]);
  });

  it("round a live count, and keep at least one bar", () => {
    expect(riemann(square, 0, 1, 4.6, "left")).toHaveLength(5);
    expect(riemann(square, 0, 1, 0.2, "left")).toHaveLength(1);
  });

  it("sum towards the integral as they narrow, signed like it", () => {
    expect(riemannSum(riemann(square, 0, 3, 4, "left"))).toBeLessThan(9);
    expect(riemannSum(riemann(square, 0, 3, 4, "right"))).toBeGreaterThan(9);
    expect(riemannSum(riemann(square, 0, 3, 100, "mid"))).toBeCloseTo(9, 2);
    expect(riemannSum(riemann(square, 3, 0, 100, "mid"))).toBeCloseTo(-9, 2);
    expect(integral(Math.sin, 0, 2 * Math.PI)).toBeCloseTo(0, 6);
    expect(integral(square, 0, 3)).toBeCloseTo(9, 6);
  });

  it("flatten where the curve isn't defined", () => {
    expect(riemann((x) => 1 / x, 0, 1, 2, "left")[0]!.y).toBe(0);
  });
});

describe("shaded regions", () => {
  it("outline the top left to right and come back along the bottom", () => {
    const { xs, ys } = regionOutline(() => 0, (x) => x, 0, 2, [-5, 5], 2);
    expect(xs).toEqual([0, 1, 2, 2, 1, 0]);
    expect(ys).toEqual([0, 1, 2, 0, 0, 0]);
  });

  it("hold infinite edges just past the view and close up where a curve is undefined", () => {
    const { ys } = regionOutline((x) => (x < 1 ? Number.NaN : x), () => Infinity, 0, 2, [0, 4], 2);
    expect(ys.slice(0, 3)).toEqual([8, 8, 8]);
    expect(ys.slice(3)).toEqual([2, 1, 8]);
  });

  it("measure signed areas, rectangle totals and the gap between curves", () => {
    const state = plot.state.parse({
      functions: [{ expr: "x" }, { expr: "x^2" }],
      areas: [{ fn: 0, from: -1, to: 2 }, { fn: 1, from: 0, to: 1, rects: 2, rule: "right" }, { between: [0, 1], from: 0, to: 1 }, { fn: 0, side: "below" }],
    });
    const fns = bindFunctions(state);
    expect(areaValue(state.areas[0]!, state, fns)).toBeCloseTo(1.5);
    expect(areaValue(state.areas[1]!, state, fns)).toBeCloseTo(0.625);
    expect(areaValue(state.areas[2]!, state, fns)).toBeCloseTo(1 / 6);
    expect(areaValue(state.areas[3]!, state, fns)).toBeUndefined();
  });

  it("default to the view, narrowed to the function's domain", () => {
    const state = plot.state.parse({ functions: [{ expr: "1", domain: [1, 3] }], areas: [{ fn: 0 }], xRange: [-5, 5] });
    expect(areaValue(state.areas[0]!, state, limitToDomains(state, bindFunctions(state)))).toBeCloseTo(2);
  });
});

describe("plot sliders", () => {
  const params = Object.entries(plot.state.parse({ params: { a: { value: 1, min: 0, max: 2 }, b: { value: 1, min: 0, max: 2 }, c: { value: 1, min: 0, max: 2 } } }).params);

  it("hides only params whose value is lesson-driven and keeps standalone ones", () => {
    const live = new Set(["params.a.value", "params.c.value"]);
    expect(sliderParams(params, (p) => live.has(p)).map(([n]) => n)).toEqual(["b"]);
  });

  it("keeps every slider when nothing is live", () => {
    expect(sliderParams(params, () => false)).toHaveLength(3);
  });

  it("matches the engine's live path for a param value", async () => {
    const { extractLive } = await import("../../../engine/src/live.ts");
    const state = { params: { a: { value: { "=": "k" }, min: 0, max: 2 }, b: { value: 1, min: 0, max: 2 } } };
    const { live } = extractLive(state, {} as never, { expression: () => () => 1 } as never);
    expect(Object.keys(live)).toEqual(["params.a.value"]);
    expect(sliderParams(Object.entries(state.params), (p) => p in live).map(([n]) => n)).toEqual(["b"]);
  });
});
