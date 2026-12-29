import { describe, expect, it } from "vitest";
import { outline, resample } from "../src/drawing/curve.ts";
import { fitFrame, MARGIN } from "../src/drawing/fit.ts";
import { circleOutline, lineOutline, rectOutline } from "../src/drawing/geometry.ts";
import { apply, invert, mul, rotation, translate } from "../src/drawing/matrix.ts";

describe("frame fit", () => {
  it("fits at one scale, centred, inside the margin", () => {
    const f = fitFrame([100, 50], 400, 400, false);
    expect(f.scale).toBeCloseTo((400 - 2 * MARGIN) / 100);
    expect(f.left).toBeCloseTo(MARGIN);
    expect(f.top + f.height / 2).toBeCloseTo(200);
  });

  it("puts the origin at the bottom with yUp, and inverts exactly", () => {
    const f = fitFrame([10, 10], 200, 200, true);
    const origin = apply(f.m, 0, 0);
    expect(origin.y).toBeCloseTo(f.top + f.height);
    const back = apply(invert(f.m), origin.x, origin.y);
    expect(back.x).toBeCloseTo(0);
    expect(back.y).toBeCloseTo(0);
  });

  it("keeps a thin strip inside a narrow box", () => {
    const f = fitFrame([400, 20], 315, 520, false);
    expect(f.left).toBeGreaterThanOrEqual(MARGIN - 1e-9);
    expect(f.left + f.width).toBeLessThanOrEqual(315 - MARGIN + 1e-9);
  });
});

describe("matrices", () => {
  it("turns clockwise on screen with y down", () => {
    const p = apply(rotation(90), 1, 0);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(1);
  });
  it("composes children inside groups", () => {
    const m = mul(translate(10, 0), rotation(90));
    const p = apply(m, 1, 0);
    expect(p.x).toBeCloseTo(10);
    expect(p.y).toBeCloseTo(1);
  });
});

describe("shapes on screen", () => {
  const m = fitFrame([100, 100], 232, 232, false).m; // 2 px per unit

  it("draws a rect flipped, not missing, when w or h goes negative", () => {
    const a = rectOutline({ kind: "rect", x: 10, y: 10, w: 20, h: 10 }, m);
    const b = rectOutline({ kind: "rect", x: 30, y: 20, w: -20, h: -10 }, m);
    expect(a.d).not.toBe("");
    expect(b.box).toEqual(a.box);
  });

  it("holds nothing for NaN and zero sizes", () => {
    expect(rectOutline({ kind: "rect", x: Number.NaN, y: 0, w: 1, h: 1 }, m).d).toBe("");
    expect(circleOutline({ kind: "circle", x: 5, y: 5, r: 0 }, m, "soft").d).toBe("");
    expect(circleOutline({ kind: "circle", x: 5, y: 5, r: 3, sweep: [30, 30] }, m, "soft").d).toBe("");
  });

  it("draws a full ring for a sweep of 360 or more", () => {
    const o = circleOutline({ kind: "circle", x: 50, y: 50, r: 10, sweep: [0, 400] }, m, "soft");
    expect(o.closed).toBe(true);
    expect(o.box.r - o.box.l).toBeCloseTo(40, 0);
  });

  it("draws a wedge through the centre, and an arc when unfilled", () => {
    const wedge = circleOutline({ kind: "circle", x: 50, y: 50, r: 10, sweep: [0, 90] }, m, "soft");
    const arc = circleOutline({ kind: "circle", x: 50, y: 50, r: 10, sweep: [0, 90] }, m, "none");
    expect(wedge.closed).toBe(true);
    expect(arc.closed).toBe(false);
  });

  it("gives arrows a head and stops the line short of the tip", () => {
    const o = lineOutline({ kind: "arrow", from: [10, 50], to: [90, 50] }, m, "end");
    expect(o.heads).toHaveLength(1);
    expect(o.d).not.toContain("180");
  });

  it("bows a bent line to the left of its direction", () => {
    const o = lineOutline({ kind: "line", from: [10, 50], to: [90, 50], bend: 1 }, m, "none");
    expect(o.box.t).toBeLessThan(apply(m, 0, 50).y - 10);
  });
});

describe("outlines and morphs", () => {
  it("passes a smooth closed outline through every point", () => {
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const o = outline(pts, true, true, 0.5);
    for (const p of pts) expect(o.dense.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-6)).toBe(true);
    expect(o.d.endsWith("Z")).toBe(true);
  });

  it("draws nothing for a path whose points all coincide", () => {
    expect(outline([{ x: 1, y: 1 }, { x: 1, y: 1 }], false, false).d).toBe("");
  });

  it("resamples by length to any count, keeping the ends", () => {
    const r = resample([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 5);
    expect(r).toHaveLength(5);
    expect(r[0]).toEqual({ x: 0, y: 0 });
    expect(r[2]!.x).toBeCloseTo(10);
    expect(r[4]).toEqual({ x: 10, y: 10 });
  });
});
