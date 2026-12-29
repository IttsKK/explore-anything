import { buildStage, compile, createWorkspace, modelOf, Registry, writeStep } from "@explore/engine";
import { StepInput } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { builtInKits } from "../../../server/src/kits.ts";
import lesson from "../examples/wing-lift.json";

const step = StepInput.parse(lesson.steps[0]);

function model() {
  const registry = new Registry(builtInKits);
  let workspace = createWorkspace(lesson.title, lesson.plan);
  const res = writeStep(workspace, workspace.plan[0]!.id, step, registry);
  workspace = res.workspace;
  return { warnings: res.warnings, model: modelOf(buildStage(workspace, workspace.plan[0]!.id, registry)) };
}

const { warnings, model: m } = model();
const at = (aoa: number) => m.evaluate({ aoa });
/** One named value at an angle; a missing name fails the test instead of passing as undefined. */
function val(aoa: number, name: string): number {
  const v = at(aoa)[name];
  if (v === undefined) throw new Error(`wing-lift has no value "${name}" at ${aoa}°`);
  return v;
}
const angles = Array.from({ length: 45 }, (_, i) => -2 + i * 0.5);

describe("wing-lift example", () => {
  it("is one standalone step with angle of attack as its only control", () => {
    expect(lesson.plan).toHaveLength(1);
    expect(lesson.steps).toHaveLength(1);
    expect(lesson.steps[0]!.controls).toEqual(["aoa"]);
    expect(warnings).toEqual([]);
  });

  it("makes no lift at the cambered section's zero-lift angle, and holds the plane up near 2°", () => {
    expect(val(-2, "lift")).toBeCloseTo(0, 6);
    const level = angles.find((a) => val(a, "lw") >= 1)!;
    expect(level).toBeGreaterThanOrEqual(1.5);
    expect(level).toBeLessThanOrEqual(2.5);
  });

  it("grows lift with angle up to a stall near 16°, then loses it", () => {
    const lifts = angles.map((a) => val(a, "lift"));
    const peak = angles[lifts.indexOf(Math.max(...lifts))]!;
    expect(peak).toBe(16);
    for (let i = 1; angles[i]! <= 16; i++) expect(lifts[i]).toBeGreaterThan(lifts[i - 1]!);
    expect(val(20, "lift")).toBeLessThan(val(16, "lift"));
    expect(val(14, "st")).toBe(0);
    expect(val(20, "st")).toBe(1);
  });

  it("turns the air further down as lift grows: the downwash follows lift", () => {
    for (const [a, b] of [[0, 6], [6, 12], [12, 16]]) expect(val(b!, "dw")).toBeGreaterThan(val(a!, "dw"));
    expect(val(20, "dw")).toBeLessThan(val(16, "dw"));
    // Behind the wing the streamlines sit lower at higher lift (s10 is a sample past the trailing edge).
    expect(val(12, "s10")).toBeGreaterThan(val(2, "s10"));
  });

  it("never shows equal transit: with lift, the top parcel reaches the tail while the bottom one lags", () => {
    for (const a of [2, 6, 10, 14]) {
      const v = at(a);
      expect(v.ft).toBe(1);
      expect(v.fb).toBeLessThan(1);
      expect(v.fb).toBeGreaterThan(0.4);
    }
    expect(val(-2, "fb")).toBeCloseTo(1, 6);
    expect(val(10, "fb")).toBeLessThan(val(4, "fb"));
  });

  it("keeps the drawing inside the frame at every angle", () => {
    const state = (lesson.steps[0]!.changes[1] as { items: { state: { frame: number[]; shapes: { id?: string; points?: [number, unknown][] }[] } }[] }).items[0]!.state;
    const [, height] = state.frame;
    const lines = state.shapes.filter((s) => s.points && /^(up|lo)\d$/.test(s.id ?? ""));
    expect(lines.length).toBeGreaterThanOrEqual(6);
    for (const a of angles) {
      const v = at(a);
      for (const line of lines) {
        for (const [, y] of line.points!) {
          const value = compile((y as { "=": string })["="], Object.keys(v))(v);
          expect(value).toBeGreaterThan(0);
          expect(value).toBeLessThan(height!);
        }
      }
    }
  });
});
