import { describe, expect, it } from "vitest";
import { clippedLength, distanceTo, overlapArea, rectAt } from "@explore/kit-core";
import { axisAt, niceStep } from "../src/shared/jsx/frame.ts";
import { crowded, DOT_ROOM } from "../src/plot/draw.ts";

describe("label collisions", () => {
  const box = rectAt(50, 50, 20, 10);

  it("measures how much of a line runs through a label", () => {
    expect(clippedLength(0, 50, 100, 50, box)).toBeCloseTo(20);
    expect(clippedLength(50, 0, 50, 100, box)).toBeCloseTo(10);
    expect(clippedLength(0, 0, 100, 0, box)).toBe(0);
    expect(clippedLength(45, 50, 55, 50, box)).toBeCloseTo(10);
  });

  it("knows when labels overlap and how far a point is from one", () => {
    expect(overlapArea(box, rectAt(60, 50, 20, 10))).toBeCloseTo(100);
    expect(overlapArea(box, rectAt(90, 50, 20, 10))).toBe(0);
    expect(distanceTo(50, 50, box)).toBe(0);
    expect(distanceTo(70, 50, box)).toBeCloseTo(10);
  });
});

describe("axis spacing", () => {
  it("picks round steps at least as wide as asked", () => {
    expect(niceStep(0.3)).toBe(0.5);
    expect(niceStep(1)).toBe(1);
    expect(niceStep(1.2)).toBe(2);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(0.012)).toBeCloseTo(0.02);
  });
});

describe("where the axes run", () => {
  it("crosses at 0 when 0 is in view, so lessons whose ranges hold 0 draw as before", () => {
    expect(axisAt([-3, 5])).toBe(0);
    expect(axisAt([0, 10])).toBe(0);
    expect(axisAt([-10, 0])).toBe(0);
  });

  it("runs along the low edge when 0 is out of view, so its numbers sit in the margin left for them", () => {
    // A market priced from 2: the quantity axis sits at price 2, its numbers above the axis title, not under it.
    expect(axisAt([2, 10])).toBe(2);
    expect(axisAt([20, 110])).toBe(20);
    expect(axisAt([-10, -2])).toBe(-10);
  });
});

describe("dots that meet", () => {
  const at = (...xs: number[]) => xs.map((x) => ({ x, y: 100 }));

  it("shows every dot while they're apart", () => {
    expect(crowded(at(0, DOT_ROOM, 2 * DOT_ROOM), [true, true, true])).toEqual([false, false, false]);
  });

  it("hides a fixed dot that would sit on one listed before it", () => {
    // A market near its threshold: the shortage's ends (Qs, Qd) and the equilibrium (E) all meet.
    expect(crowded(at(0, 10, 5), [true, true, true])).toEqual([false, true, true]);
    // E clear of Qs but on Qd: still one pile.
    expect(crowded(at(0, 40, 50), [true, true, true])).toEqual([false, false, true]);
  });

  it("measures only against dots still showing", () => {
    // The middle dot gives way to the first, so the third is judged against the first alone.
    expect(crowded(at(0, DOT_ROOM - 1, 2 * DOT_ROOM - 2), [true, true, true])).toEqual([false, true, false]);
  });

  it("never hides a dot the learner can drag", () => {
    expect(crowded(at(0, 0), [true, false])).toEqual([false, false]);
  });
});
