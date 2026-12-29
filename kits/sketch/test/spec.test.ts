import { describe, expect, it } from "vitest";
import { drawing } from "../src/drawing/spec.ts";
import { changed, showShapes, stepTargets } from "../src/drawing/numbers.ts";
import { dragTo, summary, unwrap } from "../src/drawing/drag.ts";
import type { HandleShape } from "../src/drawing/kinds.ts";

const parse = (state: unknown) => drawing.state.safeParse(state);
const messages = (state: unknown) => {
  const r = parse(state);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("validation says what to do", () => {
  it("names colours as tones", () => {
    expect(messages({ shapes: [{ kind: "rect", x: 0, y: 0, w: 1, h: 1, stroke: "red" }] })[0]).toMatch(/colours come from "tone": ink, accent/);
  });
  it("points polygons at path", () => {
    expect(messages({ shapes: [{ kind: "polygon" }] })[0]).toMatch(/use "path" \(with closed: true/);
  });
  it("keeps handles at the top level", () => {
    expect(messages({ shapes: [{ kind: "group", children: [{ kind: "handle", id: "h", x: 1, y: 1 }] }] })[0]).toMatch(/Handles go at the top level/);
  });
  it("checks ids, grid rows and keys", () => {
    expect(messages({ shapes: [{ kind: "circle", id: "a", x: 0, y: 0, r: 1 }, { kind: "group", children: [{ kind: "circle", id: "a", x: 0, y: 0, r: 1 }] }] })[0]).toMatch(/"a" is used twice/);
    expect(messages({ shapes: [{ kind: "grid", x: 0, y: 0, cell: 1, rows: 2, cols: 3, cells: ["....", ".."] }] })[0]).toBe("Row 1 has 4 cells; the grid has 3 columns");
    expect(messages({ shapes: [{ kind: "grid", x: 0, y: 0, cell: 1, rows: 1, cols: 2, cells: ["z."], key: { ".": { mark: "none" } } }] })[0]).toBe("'z' in row 1 isn't in the key; the key has '.'");
  });
  it("needs a known focus and a reachable snap grid", () => {
    expect(messages({ shapes: [{ kind: "circle", id: "a", x: 0, y: 0, r: 1 }], focus: ["b"] })[0]).toMatch(/No shape "b"/);
    expect(messages({ shapes: [{ kind: "handle", id: "h", x: 0, y: 0, snap: "board" }] })[0]).toMatch(/No grid "board"/);
  });
  it("accepts the example and a small drawing with defaults", () => {
    expect(parse(drawing.example).success).toBe(true);
    const r = parse({ shapes: [{ kind: "rect", x: 1, y: 1, w: 5, h: 5 }] });
    expect(r.success && r.data.frame).toEqual([100, 75]);
  });
});

describe("what glides", () => {
  const shapes = [
    { kind: "group" as const, id: "g", x: 5, children: [{ kind: "circle" as const, id: "c", x: 1, y: 2, r: 3 }] },
    { kind: "line" as const, from: [0, 0] as [number, number], to: [4, 4] as [number, number] },
  ];
  it("keys numbers by state path, nested and positional", () => {
    const t = stepTargets(shapes, () => false);
    expect(t["shapes.g.x"]).toBe(5);
    expect(t["shapes.g.children.c.r"]).toBe(3);
    expect(t["shapes.1.to.1"]).toBe(4);
  });
  it("leaves out numbers that follow a value", () => {
    const t = stepTargets(shapes, (p) => p === "shapes.g.x");
    expect("shapes.g.x" in t).toBe(false);
  });
  it("rebuilds the drawing from gliding numbers", () => {
    const out = showShapes(shapes, (p, raw) => (p === "shapes.g.children.c.x" ? 9 : raw));
    expect((out[0] as { children: { x: number }[] }).children[0]!.x).toBe(9);
  });
  it("notices a moved number", () => {
    expect(changed({ a: 1 }, { a: 1 })).toBe(false);
    expect(changed({ a: 1 }, { a: 2 })).toBe(true);
    expect(changed({ a: 1 }, { b: 1 })).toBe(true);
  });
});

describe("dragging handles", () => {
  const h: HandleShape = { kind: "handle", id: "subject", x: 10, y: 40, label: "Subject" };
  it("moves only the free axes, snapped", () => {
    const m = dragTo({ ...h, snap: 5 }, { x: 23, y: 12 }, { x: true, y: false, angle: false }, undefined, false);
    expect(m.patch).toEqual({ x: 25 });
  });
  it("turns a dial without spinning round", () => {
    const dial: HandleShape = { kind: "handle", id: "d", around: [0, 0], r: 10, angle: 350 };
    const m = dragTo(dial, { x: 10, y: 1 }, { x: false, y: false, angle: true }, undefined, false);
    expect(m.patch.angle).toBeCloseTo(365.7, 0);
    expect(unwrap(10, 350)).toBe(370);
  });
  it("snaps to grid cells and reports them from the grid's corner", () => {
    const grid = { kind: "grid" as const, id: "b", x: 0, y: 0, cell: 10, rows: 8, cols: 8, from: "bottom-left" as const };
    const m = dragTo({ ...h, snap: "b" }, { x: 23, y: 71 }, { x: true, y: true, angle: false }, grid, false);
    expect(m.patch).toEqual({ x: 25, y: 75 });
    expect(m.cell).toEqual({ row: 1, col: 3 });
    expect(summary(h, m)).toBe("Moved the subject to row 1, column 3");
  });
});

describe("icons and heat", () => {
  it("draws icons by name, and says what to use for an unknown one", () => {
    expect(parse({ shapes: [{ kind: "icon", name: "gas-flame", x: 10, y: 10, tone: "hot" }] }).success).toBe(true);
    expect(messages({ shapes: [{ kind: "icon", name: "boiler", x: 10, y: 10 }] })[0]).toMatch(/No icon "boiler"; close: water-heater/);
    expect(messages({ shapes: [{ kind: "image", src: "x.png" }] })[0]).toMatch(/use "icon" with a name/);
    expect(messages({ shapes: [{ kind: "icon", name: "fan", x: 1, y: 1, fill: "solid" }] })[0]).toMatch(/"fill" isn't a icon field/);
  });
  it("takes heat on any shape, and it glides like any number", () => {
    const shapes = [{ kind: "path" as const, id: "pipe", points: [[0, 0], [10, 0]] as [number, number][], heat: 0.4 }];
    expect(parse({ shapes }).success).toBe(true);
    expect(stepTargets(shapes, () => false)["shapes.pipe.heat"]).toBe(0.4);
  });
});
