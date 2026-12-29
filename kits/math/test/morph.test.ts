import { describe, expect, it } from "vitest";
import { between, movedCurves } from "../src/plot/morph.ts";

const curve = (expr: string, more: Partial<{ label: string; tone: "accent" | "ok" | "muted"; dashed: boolean }> = {}) => ({ expr, tone: "accent" as const, dashed: false, ...more });
const f = (k: number) => (x: number) => k - 0.1 * x;

describe("a curve that changes formula", () => {
  it("moves from the old curve it most likely is, leaving a dashed copy where it was", () => {
    const before = [curve("10 - 0.1*x", { label: "Demand" }), curve("2 + 0.1*x", { label: "Supply", tone: "ok" })];
    const after = [curve("10 - 0.1*x", { label: "Old demand", tone: "muted", dashed: true }), before[1]!, curve("13 - 0.1*x", { label: "New demand" })];
    const moves = movedCurves(before, [f(10), f(2)], after);
    expect([...moves.keys()]).toEqual([2]);
    expect(moves.get(2)!(0)).toBe(10);
  });

  it("prefers the same label, and draws in a curve with nothing to move from", () => {
    const before = [curve("x", { label: "a" }), curve("2*x", { label: "b" })];
    const moves = movedCurves(before, [f(1), f(2)], [curve("x"), curve("3*x", { label: "b" }), curve("x^2", { tone: "ok" })]);
    expect(moves.get(1)!(0)).toBe(2);
    expect(moves.has(2)).toBe(false);
  });

  it("eases between the two", () => {
    let t = 0;
    const g = between(f(10), f(13), () => t);
    expect(g(0)).toBe(10);
    t = 0.5;
    expect(g(0)).toBe(11.5);
  });
});
