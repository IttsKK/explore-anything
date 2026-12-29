import { describe, expect, it } from "vitest";
import { length, pointAt, resample, slice } from "../src/chart/geometry.ts";
import { routeOf } from "../src/chart/route.ts";
import { chart } from "../src/chart/spec.ts";
import { glowAt, instances, positions, wordsAt, type Geometry } from "../src/chart/tokens.ts";

const token = (t: Record<string, unknown>) => chart.state.parse({ nodes: [{ id: "a", label: "A" }], tokens: [{ id: "t", route: ["a", "a"], ...t }], edges: [{ from: "a", to: "a" }] }).tokens[0]!;

// A straight line of three nodes, 100 apart, with edges 80 long between their outlines.
const nodes = ["a", "b", "c"].map((id, i) => ({ id, shape: "box" as const, x: i * 100, y: 0, w: 20, h: 20 }));
const geo: Geometry = {
  nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
  edges: { "a-b": [{ x: 10, y: 0 }, { x: 90, y: 0 }], "b-c": [{ x: 110, y: 0 }, { x: 190, y: 0 }] },
};
const edges = [{ from: "a", to: "b" }, { from: "b", to: "c" }];
const route = routeOf({ route: ["a", "b", "c"] }, nodes, edges);

describe("polylines", () => {
  it("measure by arc length", () => {
    const p = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 40 }];
    expect(length(p)).toBe(70);
    expect(pointAt(p, 50)).toMatchObject({ x: 30, y: 20 });
    expect(resample(p, 8)).toHaveLength(8);
    expect(slice(p, 10, 50)).toEqual([{ x: 10, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 20 }]);
  });
});

describe("tokens on a route", () => {
  const at = (a: number) => instances(token({ at: a }), route, geo)[0];
  it("sits on the edge at its fraction of the hop", () => {
    expect(at(0)).toMatchObject({ x: 10, y: 0 });
    expect(at(0.5)!.x).toBeCloseTo(50);
    // Exactly on a node: just arrived, at the edge's end, still in view.
    expect(at(1)).toMatchObject({ x: 90, clear: 1 });
    // Past the end it waits at the last node; negative is not sent yet.
    expect(at(7)).toMatchObject({ x: 190 });
    expect(instances(token({ at: -0.5 }), route, geo)).toEqual([]);
  });
  it("passes through a node out of sight, its words fading", () => {
    const inside = at(1.07)!;
    expect(inside.x).toBeGreaterThan(90);
    expect(inside.x).toBeLessThan(110);
    expect(inside.clear).toBeLessThan(0.1);
  });
  it("streams: gap apart, circling a repeating cycle, wrapping huge values", () => {
    const cycle = routeOf({ route: ["a", "b", "c", "a"], repeat: true }, nodes, [...edges, { from: "c", to: "a" }]);
    const ps = positions(token({ at: 1000.5, count: 3, repeat: true }), cycle).map((o) => o.p);
    expect(ps.map((p) => Math.round(p * 100) / 100)).toEqual([1.5, 0.5, 2.5]);
    const open = positions(token({ at: 0.25, repeat: true, gap: 1 }), route).map((o) => o.p);
    expect(open).toEqual([0.25, 1.25, 2]);
    // A stream held back (negative) is hidden, open or round a cycle.
    expect(positions(token({ at: -1, repeat: true, gap: 0.34, count: 3 }), route)).toEqual([]);
    expect(positions(token({ at: -1, count: 3, repeat: true }), cycle)).toEqual([]);
  });
  it("words change hop by hop, with one more on arrival", () => {
    const t = token({ labels: ["ask", "answer", "done"] });
    expect([0, 0.99, 1, 2, 5].map((p) => wordsAt(t, p, 2))).toEqual(["ask", "ask", "answer", "done", "done"]);
    expect(wordsAt(token({ labels: ["go", "back"] }), 2, 2)).toBe("back");
  });
  it("lights a node fully while it's there, fading over the next hop", () => {
    expect(glowAt(0)).toBe(1);
    expect(glowAt(-0.06)).toBeCloseTo(0.5);
    expect(glowAt(0.6)).toBeLessThan(0.5);
    expect(glowAt(1.1)).toBe(0);
    expect(glowAt(0.5, true)).toBe(0);
  });
});
