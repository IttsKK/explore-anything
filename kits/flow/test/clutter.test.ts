import { describe, expect, it } from "vitest";
import { uncrowd } from "../src/chart/crowd.ts";
import { placeEdgeWords, at } from "../src/chart/edgewords.ts";
import { length, pointAt } from "../src/chart/geometry.ts";
import { forget, Motion } from "../src/chart/lost.ts";
import { estimate } from "../src/chart/shapes.ts";
import type { Marker } from "../src/chart/tokens.ts";

const marker = (token: string, key: string, x: number, y = 0): Marker => ({ key, token, x, y, angle: 0, shape: "packet", tone: "accent", opacity: 1, stuck: false, lead: false, drag: false });

describe("tokens on one spot", () => {
  it("merges copies of one stream queued on one spot into one token with a count", () => {
    const stuck = (key: string, x: number) => ({ ...marker("p", key, x), stuck: true });
    const out = uncrowd([stuck("p:1", 50), stuck("p:2", 50.5), stuck("p:3", 51), stuck("p:4", 90)]);
    expect(out.map((m) => [m.key, m.count])).toEqual([["p:1", 3], ["p:4", 1]]);
  });

  it("merges a moving stream's overlapping copies without a count", () => {
    // A repeating stream's newest dot reaches the end while the last one still lingers there.
    const out = uncrowd([marker("h", "h:1", 50), { ...marker("h", "h:0", 51), opacity: 0.4 }]);
    expect(out.map((m) => [m.key, m.count, m.opacity])).toEqual([["h:1", 1, 1]]);
  });

  it("eases different streams apart across the line, more the closer they are", () => {
    const close = uncrowd([marker("a", "a:1", 50), marker("b", "b:1", 50)]);
    expect(close[0]!.x).toBe(50);
    expect(Math.abs(close[0]!.y - close[1]!.y)).toBeCloseTo(12);
    const near = uncrowd([marker("a", "a:1", 50), marker("b", "b:1", 59)]);
    expect(Math.abs(near[0]!.y - near[1]!.y)).toBeCloseTo(6);
    const apart = uncrowd([marker("a", "a:1", 50), marker("b", "b:1", 80)]);
    expect(apart.every((m) => m.y === 0)).toBe(true);
  });
});

describe("lost packets", () => {
  it("are lost only while the stream moves forward, or just after the learner cuts", () => {
    const m = new Motion();
    m.note([{ id: "p", at: 0 }], 0);
    expect(m.moving("p", 100)).toBe(false);
    m.note([{ id: "p", at: 0.5 }], 100);
    expect(m.moving("p", 200)).toBe(true);
    expect(m.moving("p", 1000)).toBe(false);
    m.toggle(1000);
    expect(m.moving("p", 1100)).toBe(true);
  });

  it("show again when the stream is wound back", () => {
    const m = new Motion();
    m.note([{ id: "p", at: 6 }], 0);
    expect(m.note([{ id: "p", at: 0 }], 10)).toEqual(["p"]);
    const lost = { "p:3": 1, "q:1": 2 };
    expect(forget(lost, ["p"])).toEqual({ "q:1": 2 });
    expect(forget(lost, ["r"])).toBe(lost);
  });
});

describe("edge words", () => {
  // A short vertical edge with a click ring at its middle, as in a routing lesson.
  const edges = [{ from: "a", to: "b" }];
  const paths = { "a-b": [{ x: 100, y: 40 }, { x: 100, y: 70 }] };
  const nodes = [
    { shape: "circle" as const, x: 100, y: 20, w: 40, h: 40 },
    { shape: "circle" as const, x: 100, y: 90, w: 40, h: 40 },
  ];
  const place = (handles: string[]) =>
    placeEdgeWords({ edges, paths, words: { "a-b": "1" }, nodes, handles: new Set(handles), nodeHandles: [], measure: estimate, w: 300, h: 200 }).spots["a-b"]!;

  it("sit clear of a ring at the edge's middle", () => {
    const pts = paths["a-b"];
    const p = at(pts, length(pts), place(["a-b"]));
    const ring = pointAt(pts, length(pts) / 2);
    const w = estimate("1", 12, 550) + 6;
    // The nearest point of the words' box keeps more than the ring's radius away.
    const dx = Math.max(0, Math.abs(p.x - ring.x) - w / 2);
    const dy = Math.max(0, Math.abs(p.y - ring.y) - 8);
    expect(Math.hypot(dx, dy)).toBeGreaterThan(8);
  });

  it("sit beside the line, off it", () => {
    const pts = paths["a-b"];
    const p = at(pts, length(pts), place([]));
    expect(Math.abs(p.x - 100)).toBeGreaterThan(estimate("1", 12, 550) / 2 + 3);
  });
});
