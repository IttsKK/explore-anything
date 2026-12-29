import { describe, expect, it } from "vitest";
import { leastCost, routeOf, sharedHops } from "../src/chart/route.ts";

const nodes = ["h", "r1", "r2", "r3", "r4", "s"].map((id) => ({ id }));
const mesh = (w = 1, cut = 1) => [
  { from: "h", to: "r1", style: "line" as const },
  { from: "r1", to: "r2", style: "line" as const },
  { from: "r1", to: "r3", style: "line" as const, cost: 2 },
  { from: "r2", to: "r4", style: "line" as const, cost: w, up: cut },
  { from: "r3", to: "r4", style: "line" as const, cost: 2 },
  { from: "r4", to: "s", style: "line" as const },
];

describe("least-cost routes", () => {
  it("takes the cheapest working path", () => {
    expect(leastCost(nodes, mesh(), "h", "s")).toEqual({ route: ["h", "r1", "r2", "r4", "s"], cost: 4 });
  });
  it("swings over when a cost passes the alternative", () => {
    expect(leastCost(nodes, mesh(2.5), "h", "s")!.route).toEqual(["h", "r1", "r2", "r4", "s"]);
    expect(leastCost(nodes, mesh(3.5), "h", "s")!.route).toEqual(["h", "r1", "r3", "r4", "s"]);
  });
  it("breaks ties by edge order, the same way every time", () => {
    // Via r2 and via r3 both cost 6: r2's edges are listed first.
    const a = leastCost(nodes, mesh(3), "h", "s")!;
    expect(a.route).toEqual(["h", "r1", "r2", "r4", "s"]);
    expect(leastCost(nodes, mesh(3), "h", "s")).toEqual(a);
  });
  it("goes round a cut link or a downed node, and has none when every path is cut", () => {
    expect(leastCost(nodes, mesh(1, 0), "h", "s")!.route).toEqual(["h", "r1", "r3", "r4", "s"]);
    expect(leastCost(nodes.map((n) => (n.id === "r2" ? { ...n, up: 0 } : n)), mesh(), "h", "s")!.cost).toBe(6);
    const cut = mesh().map((e) => (e.to === "s" ? { ...e, up: 0 } : e));
    expect(leastCost(nodes, cut, "h", "s")).toBeNull();
    expect(routeOf({ from: "h", to: "s" }, nodes, cut)).toMatchObject({ routed: false, cost: null, hops: [] });
  });
  it("keeps arrows one way", () => {
    expect(leastCost([{ id: "a" }, { id: "b" }], [{ from: "a", to: "b" }], "b", "a")).toBeNull();
  });
  it("stops a fixed route before a cut link", () => {
    const edges = [{ from: "a", to: "b" }, { from: "b", to: "c", up: 0 }];
    const r = routeOf({ route: ["a", "b", "c"] }, [{ id: "a" }, { id: "b" }, { id: "c" }], edges);
    expect(r).toMatchObject({ reach: 1, routed: false, closed: false });
  });
  it("only circulates a cycle that repeats", () => {
    const edges = [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a" }];
    const n3 = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(routeOf({ route: ["a", "b", "c", "a"] }, n3, edges).closed).toBe(false);
    expect(routeOf({ route: ["a", "b", "c", "a"], repeat: true }, n3, edges).closed).toBe(true);
  });
  it("counts the hops two routes share", () => {
    const a = routeOf({ from: "h", to: "s" }, nodes, mesh());
    const b = routeOf({ from: "h", to: "s" }, nodes, mesh(1, 0));
    expect(sharedHops(a, b)).toBe(1);
  });
});
