import { matchProperty } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import flow, { chart } from "../src/manifest.ts";
import { estimate, ICON_ROW, nodeBox } from "../src/chart/shapes.ts";

const errors = (state: unknown) => {
  const r = chart.state.safeParse(state);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
const abc = [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }];

describe("flow chart spec", () => {
  it("accepts the example and fills in defaults", () => {
    const s = chart.state.parse(chart.example);
    expect(s.layout).toBe("flow");
    expect(s.edges[0]).toMatchObject({ style: "arrow", tone: "muted", up: 1, cost: 1 });
    expect(s.tokens[0]).toMatchObject({ shape: "packet", count: 1, repeat: false, trail: true });
    expect(flow.id).toBe("flow");
  });

  it("takes an icon on a node and heat on an edge, and sizes the node for its icon", () => {
    const s = chart.state.parse({ nodes: [{ id: "a", label: "Boiler", icon: "water-heater" }, { id: "b", label: "B" }], edges: [{ from: "a", to: "b", heat: 0.8 }] });
    expect(s.edges[0]!.heat).toBe(0.8);
    expect(errors({ nodes: [{ id: "a", label: "A", icon: "boiler" }] })[0]).toMatch(/No icon "boiler"; close:/);
    const plain = nodeBox({ label: "Boiler", shape: "box" }, estimate, false, true);
    const pictured = nodeBox({ label: "Boiler", shape: "box", icon: "water-heater" }, estimate, false, true);
    expect(pictured.h - plain.h).toBe(ICON_ROW);
    expect(pictured.icon).toBe(true);
  });

  it("makes a good chart from three fields", () => {
    expect(errors({ nodes: abc, edges: [{ from: "a", to: "b" }] })).toEqual([]);
  });

  it("says what's wrong with routes", () => {
    const edges = [{ from: "a", to: "b" }];
    expect(errors({ nodes: abc, edges, tokens: [{ id: "t", route: ["a", "b", "c"] }] })).toEqual(["No edge between b and c; add one, or change the route"]);
    expect(errors({ nodes: abc, edges, tokens: [{ id: "t", route: ["a", "z"] }] })).toEqual(['No node "z"; nodes are "a", "b", "c"']);
    expect(errors({ nodes: abc, edges, tokens: [{ id: "t", route: ["a", "b"], from: "a", to: "b" }] })[0]).toMatch(/either 'route'.*not both/);
    expect(errors({ nodes: abc, edges, tokens: [{ id: "t" }] })[0]).toMatch(/Give the token a 'route'/);
    expect(errors({ nodes: abc, edges, tokens: [{ id: "t", from: "a" }] })[0]).toMatch(/needs both 'from' and 'to'/);
    expect(errors({ nodes: abc, edges, tokens: [{ id: "t", route: ["a", "b"], label: "x", labels: ["y"] }] })[0]).toMatch(/not both/);
    // Routes may travel an arrow backwards.
    expect(errors({ nodes: abc, edges, tokens: [{ id: "t", route: ["b", "a"] }] })).toEqual([]);
  });

  it("rejects edges that would draw on top of each other, and unknown ends", () => {
    expect(errors({ nodes: abc, edges: [{ from: "a", to: "b" }, { from: "a", to: "b", label: "x" }] })[0]).toMatch(/Two edges between a and b/);
    expect(errors({ nodes: abc, edges: [{ from: "a", to: "b", style: "both" }, { from: "b", to: "a" }] })[0]).toMatch(/style 'both'/);
    expect(errors({ nodes: abc, edges: [{ from: "a", to: "b" }, { from: "b", to: "a" }] })).toEqual([]);
    expect(errors({ nodes: abc, edges: [{ from: "a", to: "q" }] })).toEqual(['No node "q"; nodes are "a", "b", "c"']);
    expect(errors({ nodes: [...abc, { id: "a", label: "again" }] })[0]).toMatch(/Two nodes are called "a"/);
    expect(errors({ nodes: abc, edges: [{ from: "a", to: "a" }] })).toEqual([]);
  });

  it("caps sizes", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ id: `n${i}`, label: `N${i}` }));
    expect(errors({ nodes: many })).not.toEqual([]);
    expect(errors({ nodes: [{ id: "a", label: "x".repeat(25) }] })).not.toEqual([]);
  });

  it("exposes its properties and inputs", () => {
    for (const p of ["shown", "nodes.dns.reached", "edges.a-b.up", "tokens.req.hop", "tokens.req.routed", "tokens.req.cost"]) expect(matchProperty(chart, p)).toBeDefined();
  });
});
