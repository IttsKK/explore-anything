import { describe, expect, it } from "vitest";
import { layoutScene, MAX_SIZE, MIN_SIZE, ringAngle, type GroupInput, type Rect } from "../src/scene/layout.ts";

const group = (over: Partial<GroupInput>): GroupInput => ({ id: "g", count: 5, layout: "row", names: "none", labelled: false, arcs: false, notesAbove: 0, notesBelow: 0, ...over });

const inside = (r: Rect, w: number, h: number) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;

describe("scene layout", () => {
  for (const layout of ["row", "column", "grid", "steps", "circle", "pile"] as const) {
    for (const count of [1, 5, 24, 60]) {
      it(`fits ${count} items in a ${layout}, in wide and narrow panels`, () => {
        for (const [w, h] of [[560, 420], [300, 520], [240, 200]] as const) {
          const out = layoutScene([group({ layout, count, names: layout === "circle" ? "outside" : "none", labelled: true })], w, h);
          const g = out.groups[0]!;
          expect(g.items).toHaveLength(count);
          expect(out.size).toBeGreaterThanOrEqual(MIN_SIZE);
          expect(out.size).toBeLessThanOrEqual(MAX_SIZE);
          // At the smallest size a very full group may run out of room; otherwise nothing is clipped.
          if (out.size > MIN_SIZE) {
            expect(inside(g.bounds, w, h)).toBe(true);
            expect(g.label.y + 8).toBeLessThanOrEqual(h);
          }
          expect(g.label.y).toBeGreaterThan(g.bounds.y + g.bounds.h);
        }
      });
    }
  }

  it("keeps items apart in a row", () => {
    const g = layoutScene([group({ count: 8 })], 600, 300).groups[0]!;
    const xs = g.items.map((p) => p.x);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeGreaterThan(layoutScene([group({ count: 8 })], 600, 300).size));
  });

  it("wraps a long row rather than shrinking it too far", () => {
    const g = layoutScene([group({ count: 40 })], 400, 400).groups[0]!;
    expect(new Set(g.items.map((p) => Math.round(p.y))).size).toBeGreaterThan(1);
  });

  it("spaces a circle evenly from the top, clockwise", () => {
    const g = layoutScene([group({ layout: "circle", count: 4 })], 400, 400).groups[0]!;
    const [top, right, bottom, left] = g.items;
    expect(top!.y).toBeLessThan(right!.y);
    expect(right!.x).toBeGreaterThan(top!.x);
    expect(bottom!.y).toBeGreaterThan(right!.y);
    expect(left!.x).toBeLessThan(top!.x);
    expect(top!.x).toBeCloseTo(bottom!.x);
    expect(ringAngle(0, 5)).toBeCloseTo(-Math.PI / 2);
  });

  it("lays a grid out in rows of the given columns", () => {
    const g = layoutScene([group({ layout: "grid", count: 12, columns: 4 })], 500, 400).groups[0]!;
    expect(new Set(g.items.map((p) => Math.round(p.y))).size).toBe(3);
    expect(new Set(g.items.map((p) => Math.round(p.x))).size).toBe(4);
  });

  it("lays steps out as a staircase: rows of 4, 3, 2, 1 from the top, lined up on the left", () => {
    const g = layoutScene([group({ layout: "steps", count: 10 })], 500, 400).groups[0]!;
    const rows = [...new Set(g.items.map((p) => Math.round(p.y)))];
    expect(rows.map((y) => g.items.filter((p) => Math.round(p.y) === y).length)).toEqual([4, 3, 2, 1]);
    const left = rows.map((y) => Math.min(...g.items.filter((p) => Math.round(p.y) === y).map((p) => Math.round(p.x))));
    expect(new Set(left).size).toBe(1);
  });

  it("gives groups their own slots, at one item size, stacking in a tall panel", () => {
    const groups = [group({ id: "a", count: 3 }), group({ id: "b", count: 12, layout: "grid" })];
    const wide = layoutScene(groups, 700, 300);
    const [a, b] = wide.groups;
    expect(a!.bounds.x + a!.bounds.w).toBeLessThan(b!.bounds.x);
    const tall = layoutScene(groups, 260, 700);
    expect(tall.groups[0]!.bounds.y + tall.groups[0]!.bounds.h).toBeLessThan(tall.groups[1]!.bounds.y);
  });

  it("stacks rows linked to each other, with the upper group's names and label on its outer side", () => {
    const rows = [group({ id: "a", count: 3, names: "below", labelled: true }), group({ id: "b", count: 4, labelled: true })];
    const out = layoutScene(rows, 800, 400, 0, 0, [[0, 1]]);
    const [a, b] = out.groups;
    expect(a!.bounds.y + a!.bounds.h).toBeLessThan(b!.bounds.y);
    expect(a!.label.y).toBeLessThan(a!.items[0]!.y);
    expect(a!.names[0]!.y).toBeLessThan(a!.items[0]!.y);
    expect(b!.label.y).toBeGreaterThan(b!.items[0]!.y);
    const columns = layoutScene(rows.map((g) => ({ ...g, layout: "column" as const })), 400, 600, 0, 0, [[0, 1]]);
    expect(columns.groups[0]!.bounds.x + columns.groups[0]!.bounds.w).toBeLessThan(columns.groups[1]!.bounds.x);
  });

  it("makes room above a row for links that arc over it, with its notes beyond the arcs", () => {
    const g = layoutScene([group({ count: 6, arcs: true, notesAbove: 1 })], 600, 400).groups[0]!;
    expect(g.arcRoom).toBeGreaterThan(40);
    expect(g.items[0]!.y - g.arcRoom).toBeGreaterThanOrEqual(g.bounds.y);
    expect(g.above[0]!.y).toBeLessThan(g.bounds.y);
    expect(layoutScene([group({ count: 40, arcs: true })], 300, 400).groups[0]!.arcRoom).toBe(0);
  });

  it("puts the same pile in the same place every time", () => {
    const a = layoutScene([group({ layout: "pile", count: 9 })], 400, 300).groups[0]!;
    const b = layoutScene([group({ layout: "pile", count: 9 })], 400, 300).groups[0]!;
    expect(a.items).toEqual(b.items);
    expect(a.turns.some((t) => t !== 0)).toBe(true);
  });

  it("leaves room for notes at the top and bottom", () => {
    const out = layoutScene([group({ count: 4 })], 400, 300, 1, 1);
    const g = out.groups[0]!;
    expect(out.top[0]!.y).toBeLessThan(g.bounds.y);
    expect(out.bottom[0]!.y).toBeGreaterThan(g.bounds.y + g.bounds.h);
  });
});
