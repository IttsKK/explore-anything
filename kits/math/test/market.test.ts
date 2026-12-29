import { matchProperty } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { market, plot } from "../src/manifest.ts";
import { bindMarket, equilibrium, inT, marketPlot, outcome, properties } from "../src/market/model.ts";

const apples = { demand: { q: "100 - 10*p" }, supply: { q: "10*p" }, xRange: [0, 110], yRange: [0, 10] };
const parse = (extra: Record<string, unknown> = {}) => market.state.parse({ ...apples, ...extra });
const issue = (state: unknown) => market.state.safeParse(state).error?.issues[0]?.message;

describe("market spec", () => {
  it("fills in names, tones and labels from the two schedules alone", () => {
    const s = parse();
    expect(s.demand).toEqual({ q: "100 - 10*p", label: "Demand", tone: "accent" });
    expect(s.supply).toMatchObject({ label: "Supply", tone: "accent-2" });
    expect([s.xLabel, s.yLabel, s.equilibriumLabel, s.ceilingLabel]).toEqual(["Quantity", "Price", "E", "Price ceiling"]);
    expect(market.display.parse({})).toEqual({ grid: true, axes: true, axisNumbers: true, labels: true, sliders: true });
  });

  it("rejects unknown names, reserved params, backwards schedules and curves that never meet", () => {
    expect(issue({ ...apples, demand: { q: "100 - b*p" } })).toMatch(/"b" isn't defined/);
    expect(issue({ ...apples, params: { q: { value: 1, min: 0, max: 2 } } })).toMatch(/"q" can't be a param name/);
    expect(issue({ ...apples, demand: { q: "10*p" }, supply: { q: "100 - 10*p" } })).toMatch(/Demand must fall/);
    expect(issue({ ...apples, supply: { q: "100 - p" }, demand: { q: "50 - 10*p" } })).toMatch(/Supply must rise/);
    expect(issue({ ...apples, supply: { q: "10*p + 200" } })).toMatch(/don't meet at any price in yRange/);
  });

  it("takes params, so a schedule can shift with a lesson value", () => {
    const s = parse({ demand: { q: "100 + s - 10*p" }, params: { s: { value: 20, min: 0, max: 40 } } });
    expect(outcome(s, bindMarket(s)).equilibrium!.price).toBeCloseTo(6);
  });

  it("declares its properties and inputs", () => {
    for (const p of ["equilibrium.price", "equilibrium.quantity", "price", "demanded", "supplied", "traded", "shortage"]) expect(matchProperty(market, p)?.type).toBe("number");
    expect(matchProperty(market, "binding")?.type).toBe("boolean");
    expect(market.inputs?.ceiling).toBeDefined();
  });
});

describe("market model", () => {
  it("finds the crossing exactly, linear or not", () => {
    expect(equilibrium({ demand: (p) => 100 - 10 * p, supply: (p) => 10 * p }, [0, 10])).toEqual({ price: expect.closeTo(5, 9), quantity: expect.closeTo(50, 7) });
    const curved = equilibrium({ demand: (p) => 120 / p, supply: (p) => 30 * Math.sqrt(p) }, [0.1, 10])!;
    expect(120 / curved.price).toBeCloseTo(30 * Math.sqrt(curved.price), 6);
    expect(equilibrium({ demand: () => 10, supply: () => 20 }, [0, 10])).toBeUndefined();
  });

  it("leaves the market at equilibrium with no ceiling, or one at or above it", () => {
    for (const ceiling of [undefined, 5, 8]) {
      const o = outcome(parse({ ceiling }), bindMarket(parse()));
      expect(o).toMatchObject({ binding: false, shortage: 0 });
      expect(o.price).toBeCloseTo(5);
      expect(o.traded).toBeCloseTo(50);
    }
  });

  it("holds the price at a binding ceiling: sellers bring less, buyers want more", () => {
    const o = outcome(parse({ ceiling: 3 }), bindMarket(parse()));
    expect(o).toMatchObject({ binding: true, price: 3, demanded: 70, supplied: 30, traded: 30, shortage: 40 });
    expect(o.equilibrium!.price).toBeCloseTo(5);
    expect(properties(o)).toMatchObject({ price: 3, shortage: 40, binding: true, "equilibrium.price": expect.closeTo(5, 6) });
  });

  it("publishes nulls, not NaN, when nothing crosses in view", () => {
    const o = outcome({ yRange: [0, 10], ceiling: 3 }, { demand: () => 10, supply: () => 20 });
    expect(properties(o)).toMatchObject({ "equilibrium.price": null, price: null, shortage: 0, binding: false });
  });
});

describe("market drawn as a plot", () => {
  it("rewrites p as the plot's t without touching longer names", () => {
    expect(inT("100 - 10*p + pi*sp + p^2")).toBe("100 - 10*t + pi*sp + t^2");
  });

  it("is a valid plot state: curves, equilibrium with drops, and no shortage when the ceiling doesn't bind", () => {
    const s = parse({ ceiling: 7 });
    const out = marketPlot(s, outcome(s, bindMarket(s)));
    expect(plot.state.safeParse(out).success).toBe(true);
    expect(out.curves.map((c) => [c.x, c.y, c.label])).toEqual([["100 - 10*t", "t", "Demand"], ["10*t", "t", "Supply"]]);
    expect(out.points.map((p) => [p.id, p.tone])).toEqual([["E", "ink"]]);
    expect(out.guides).toEqual([{ y: 7, label: "Price ceiling" }]);
    expect(out.segments.every((g) => g.style === "dashed")).toBe(true);
    expect(out.notes).toEqual([]);
  });

  it("marks a binding ceiling's shortage as a band from supplied to demanded, the equilibrium faded", () => {
    const s = parse({ ceiling: 3 });
    const out = marketPlot(s, outcome(s, bindMarket(s)));
    expect(plot.state.safeParse(out).success).toBe(true);
    expect(out.points.map((p) => [p.id, p.x, p.y, p.tone])).toEqual([["Qs", 30, 3, "accent-2"], ["Qd", 70, 3, "accent"], ["E", expect.closeTo(50, 6), expect.closeTo(5, 6), "muted"]]);
    const band = out.segments.find((g) => g.style === "band")!;
    expect([band.from.x, band.to.x, band.tone]).toEqual([30, 70, "warn"]);
    expect(out.notes[0]).toMatchObject({ x: 50, y: 3, text: "shortage" });
  });
});
