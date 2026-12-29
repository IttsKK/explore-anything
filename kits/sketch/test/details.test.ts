import { describe, expect, it } from "vitest";
import { floatHeight, floatSpot, hotspots, isCompact, litParts, roomyHeight } from "../src/drawing/details.ts";
import { buildScene } from "../src/drawing/scene.ts";
import { drawing } from "../src/drawing/spec.ts";

const measure = (text: string, size: number) => text.length * size * 0.55;
const messages = (state: unknown) => {
  const r = drawing.state.safeParse(state);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

const shapes = [
  { kind: "rect" as const, id: "big", x: 0, y: 0, w: 50, h: 40 },
  { kind: "group" as const, id: "pair", children: [{ kind: "circle" as const, id: "a", x: 70, y: 10, r: 4 }, { kind: "circle" as const, id: "b", x: 90, y: 30, r: 4 }] },
  { kind: "rect" as const, id: "tiny", x: 10, y: 10, w: 1, h: 1 },
  { kind: "rect" as const, id: "gone", x: 60, y: 60, w: 5, h: 5, opacity: 0 },
];
const scene = buildScene({ shapes, m: [1, 0, 0, 1, 0, 0], focus: new Set(), points: () => ({ points: [], morphing: false }), measure });

describe("parts to explore", () => {
  it("checks that every part is drawn and titles are unique", () => {
    expect(messages({ shapes, details: [{ title: "Big", text: "x", parts: ["nope"] }] })[0]).toMatch(/No shape "nope" for "Big"/);
    expect(messages({ shapes, details: [{ title: "Big", text: "x", parts: ["big"] }, { title: "Big", text: "y", parts: ["tiny"] }] })[0]).toMatch(/"Big" is used twice/);
    expect(messages({ shapes, details: [{ title: "Big", text: "x".repeat(221), parts: ["big"] }] }).length).toBe(1);
    expect(messages({ shapes, details: [{ title: "Big", text: "x", parts: ["big"] }] })).toEqual([]);
  });

  it("makes one tap target per part, round all its shapes, with a group's id covering its children", () => {
    const spots = hotspots([{ title: "Pair", text: "", parts: ["pair"] }], scene);
    expect(spots).toHaveLength(1);
    expect(spots[0]!.box.l).toBeLessThanOrEqual(66);
    expect(spots[0]!.box.r).toBeGreaterThanOrEqual(94);
  });

  it("pads small parts to a finger's size and draws them on top of big ones", () => {
    const spots = hotspots(
      [
        { title: "Tiny", text: "", parts: ["tiny"] },
        { title: "Big", text: "", parts: ["big"] },
      ],
      scene,
    );
    expect(spots.map((s) => s.index)).toEqual([1, 0]);
    const tiny = spots[1]!.box;
    expect(tiny.r - tiny.l).toBeGreaterThanOrEqual(24);
    expect(tiny.b - tiny.t).toBeGreaterThanOrEqual(24);
  });

  it("has no target for a part with nothing showing, but keeps a hidden piece in a showing part's box", () => {
    expect(hotspots([{ title: "Gone", text: "", parts: ["gone"] }], scene)).toEqual([]);
    const [both] = hotspots([{ title: "Both", text: "", parts: ["big", "gone"] }], scene);
    expect(both!.box.r).toBeGreaterThanOrEqual(65);
  });

  it("lights the step's focus plus the open and pointed-at parts", () => {
    const d = [
      { title: "A", text: "", parts: ["a"] },
      { title: "B", text: "", parts: ["b", "big"] },
    ];
    expect([...litParts(["tiny"], d, 1, -1)].sort()).toEqual(["b", "big", "tiny"]);
  });

  it("goes compact when the words would squeeze the drawing", () => {
    const d = [{ title: "Part", text: "word ".repeat(40), parts: ["a"] }];
    const wide = roomyHeight(d, 800, measure);
    const narrow = roomyHeight(d, 380, measure);
    expect(narrow).toBeGreaterThan(wide);
    expect(isCompact(600, 22, wide)).toBe(false);
    expect(isCompact(220, 37, narrow)).toBe(true);
  });
});

describe("the compact card for an open part", () => {
  const text = "Part. " + "word ".repeat(30);
  const area = { w: 360, h: 300 };
  const overlaps = (s: ReturnType<typeof floatSpot>, part: { l: number; t: number; r: number; b: number }, height: number) => {
    const top = s.edge === "top" ? s.y : s.y - height;
    return s.left < part.r && s.left + s.width > part.l && top < part.b && top + height > part.t;
  };

  it("sits above or below the part at full width when there's room", () => {
    const low = { l: 40, t: 200, r: 300, b: 260 };
    const s = floatSpot(area, low, text, measure);
    expect(s.edge).toBe("bottom");
    expect(s.width).toBeGreaterThan(300);
    expect(overlaps(s, low, Math.min(s.maxHeight, floatHeight(text, s.width, measure)))).toBe(false);
    const high = { l: 40, t: 10, r: 300, b: 60 };
    expect(floatSpot(area, high, text, measure)).toMatchObject({ edge: "top" });
  });

  it("goes beside a tall part, on its roomier side, and scrolls rather than covering it", () => {
    const tall = { l: 20, t: 4, r: 140, b: 150 };
    const s = floatSpot({ w: 360, h: 150 }, tall, text, measure);
    expect(s.left).toBeGreaterThanOrEqual(tall.r);
    expect(s.left + s.width).toBeLessThanOrEqual(360);
    expect(s.maxHeight).toBeLessThanOrEqual(150);
  });

  it("uses the top, full width, with no part to keep clear", () => {
    expect(floatSpot(area, undefined, text, measure)).toMatchObject({ edge: "top", left: 12, width: 336 });
  });
});
