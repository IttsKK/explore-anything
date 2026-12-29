import { describe, expect, it } from "vitest";
import { drawing } from "../src/drawing/spec.ts";
import { colourClass } from "../src/drawing/fields.ts";
import { drawGrid } from "../src/drawing/gridDraw.ts";
import { buildScene, type Item } from "../src/drawing/scene.ts";
import type { ShapeIn } from "../src/drawing/kinds.ts";

const parse = (state: unknown) => drawing.state.safeParse(state);
const messages = (state: unknown) => {
  const r = parse(state);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
const scene = (shapes: unknown[]) => {
  const r = parse({ shapes });
  if (!r.success) throw new Error(r.error.message);
  const id = [1, 0, 0, 1, 0, 0] as const;
  return buildScene({ shapes: r.data.shapes as ShapeIn[], m: [...id], focus: new Set(), points: (_, p) => ({ points: p.points.map(([x, y]) => ({ x, y })), morphing: false }), measure: (t) => t.length * 7 });
};
const byId = (items: Item[], id: string) => items.find((i) => i.id === id)!;

describe("tones and hues", () => {
  it("takes accent-2 as a tone and a named hue for a real colour", () => {
    expect(parse({ shapes: [{ kind: "circle", x: 5, y: 5, r: 3, tone: "accent-2" }] }).success).toBe(true);
    expect(parse({ shapes: [{ kind: "circle", x: 5, y: 5, r: 3, hue: "red", fill: "solid" }, { kind: "icon", name: "gas-flame", x: 1, y: 1, hue: "copper" }] }).success).toBe(true);
  });
  it("says when a hue was written as a tone, and lists the hues", () => {
    expect(messages({ shapes: [{ kind: "circle", x: 5, y: 5, r: 3, tone: "red" }] })[0]).toMatch(/"red" is a hue, not a tone: write hue: "red"/);
    expect(messages({ shapes: [{ kind: "circle", x: 5, y: 5, r: 3, hue: "crimson" }] })[0]).toMatch(/Hues are red, orange, .*skin-deep; for meaning use tone/);
    expect(messages({ shapes: [{ kind: "circle", x: 5, y: 5, r: 3, colour: "red" }] })[0]).toMatch(/or "hue" for a real thing's colour: red, orange/);
  });
  it("passes a group's hue to its parts, unless a part names its own colour", () => {
    const s = scene([{ kind: "group", hue: "green", children: [{ kind: "circle", id: "leaf", x: 1, y: 1, r: 1 }, { kind: "circle", id: "bug", x: 3, y: 1, r: 1, tone: "warn" }, { kind: "circle", id: "hot", x: 5, y: 1, r: 1, heat: 1 }] }]);
    expect(colourClass(byId(s.items, "leaf").style)).toBe("hue-green");
    expect(colourClass(byId(s.items, "bug").style)).toBe("t-warn");
    expect(byId(s.items, "hot").style.hue).toBeUndefined();
    expect(byId(s.items, "hot").style.heat).toBe(1);
  });
  it("paints a grid's hue cells solid, and keeps tone cells as a wash", () => {
    const r = parse({ shapes: [{ kind: "grid", x: 0, y: 0, cell: 20, rows: 1, cols: 3, cells: ["rgx"], key: { r: { mark: "fill", hue: "red" }, g: { mark: "fill", hue: "green" }, x: { mark: "fill", tone: "accent" } } }] });
    expect(r.success).toBe(true);
    const g = drawGrid(r.data!.shapes[0] as Extract<ShapeIn, { kind: "grid" }>, [1, 0, 0, 1, 0, 0], { tone: "ink", hue: undefined });
    expect(g.marks.map((m) => [m.colour, m.real])).toEqual([
      ["hue-red", true],
      ["hue-green", true],
      ["t-accent", false],
    ]);
  });
});

describe("exact rgb colours", () => {
  it("takes rgb on shapes and words, and checks it's three numbers", () => {
    expect(parse({ shapes: [{ kind: "rect", x: 0, y: 0, w: 5, h: 5, rgb: [255, 128, 0], fill: "solid" }, { kind: "text", x: 1, y: 1, text: "Hi", rgb: [0, 0, 0] }] }).success).toBe(true);
    expect(parse({ shapes: [{ kind: "rect", x: 0, y: 0, w: 5, h: 5, rgb: [255, 128] }] }).success).toBe(false);
    expect(messages({ shapes: [{ kind: "rect", x: 0, y: 0, w: 5, h: 5, hex: "#fff" }] })[0]).toMatch(/"rgb": \[r, g, b\]/);
  });
  it("renders as rgb(), clamped and rounded, and gives up on a broken number", async () => {
    const { rgbColour } = await import("../src/drawing/trueColour.ts");
    expect(rgbColour([300, 127.6, -4])).toBe("rgb(255 128 0)");
    expect(rgbColour([Number.NaN, 0, 0])).toBeUndefined();
    expect(rgbColour(undefined)).toBeUndefined();
  });
  it("passes a group's rgb to its parts, unless a part names its own colour", () => {
    const s = scene([{ kind: "group", rgb: [10, 20, 30], children: [{ kind: "circle", id: "a", x: 1, y: 1, r: 1 }, { kind: "circle", id: "b", x: 3, y: 1, r: 1, tone: "warn" }, { kind: "circle", id: "c", x: 5, y: 1, r: 1, rgb: [1, 2, 3] }] }]);
    expect(byId(s.items, "a").style.rgb).toEqual([10, 20, 30]);
    expect(byId(s.items, "b").style.rgb).toBeUndefined();
    expect(byId(s.items, "c").style.rgb).toEqual([1, 2, 3]);
  });
});
