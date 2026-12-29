import { expect, it } from "vitest";
import { clipEnds } from "../src/chart/shapes.ts";

it("clips both ends of a straight two-point link to the boxes' outlines", () => {
  const a = { shape: "box" as const, x: 0, y: 0, w: 40, h: 20 };
  const b = { shape: "pill" as const, x: 0, y: 100, w: 60, h: 30 };
  const p = clipEnds([{ x: 0, y: 0 }, { x: 0, y: 100 }], a, b, 2, 3);
  expect(p[0]!.y).toBeCloseTo(12, 0);
  expect(p.at(-1)!.y).toBeCloseTo(82, 0);
});
