import { buildStage, createWorkspace, modelOf, Registry, writeStep } from "@explore/engine";
import { StepInput } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { builtInKits } from "../../../server/src/kits.ts";
import lesson from "../examples/bike-pump.json";

/** The bike-pump example: barrel and tire pressures must follow the gas, stroke by stroke. */
function stages() {
  const registry = new Registry(builtInKits);
  let workspace = createWorkspace(lesson.title, lesson.plan);
  const warnings: string[] = [];
  for (const [i, step] of lesson.steps.entries()) {
    const res = writeStep(workspace, workspace.plan[i]!.id, StepInput.parse(step), registry);
    workspace = res.workspace;
    warnings.push(...res.warnings.map(String));
  }
  const model = (i: number) => modelOf(buildStage(workspace, workspace.plan[i]!.id, registry));
  return { warnings, first: model(0), second: model(1) };
}

const { warnings, first, second } = stages();
const STROKE = 1.5; // seconds per stroke: 80% pushing down, 20% pulling back up
type Model = typeof first;
/** Reads one named value at an input; a missing name fails the test instead of passing as undefined. */
function read(model: Model, inputs: Record<string, number>): (name: string) => number {
  const values = model.evaluate(inputs);
  return (name) => {
    const x = values[name];
    if (x === undefined) throw new Error(`bike-pump has no value "${name}"`);
    return x;
  };
}
const at = (t: number, p0 = 3) => read(first, { t, p0 });
const times = Array.from({ length: 1201 }, (_, i) => i * 0.01);

describe("bike-pump example", () => {
  it("writes cleanly and is driven by one played time value", () => {
    expect(warnings).toEqual([]);
    expect(lesson.steps.every((s) => s.controls.length === 1 && s.controls[0] === "t")).toBe(true);
  });

  it("squeezes the barrel's own air (Boyle) until it passes the tire, with the valve shut", () => {
    for (const t of [0, 0.3, 0.6, 0.85]) {
      const v = at(t);
      expect(v("open")).toBe(0);
      expect(v("P")).toBeCloseTo(32 / (32 - v("s")), 9);
      expect(v("pT")).toBe(3);
    }
  });

  it("opens the valve where the barrel reaches the tire, then barrel and tire rise together", () => {
    const open = times.find((t) => at(t)("open") === 1)!;
    expect(at(open)("s")).toBeCloseTo(32 * (1 - 1 / 3), 0);
    for (const t of [open + 0.05, open + 0.15, 1.19]) {
      const v = at(t);
      expect(v("open")).toBe(1);
      expect(v("P")).toBeCloseTo(v("pT"), 9);
      expect(v("pT")).toBeGreaterThan(3);
    }
    // The barrel is no longer capped at the tire's starting pressure.
    expect(at(1.19)("P")).toBeGreaterThan(3.1);
  });

  it("never lets the tire lose air while time runs forward: the valve is one-way", () => {
    let last = 0;
    for (const t of times) {
      const pT = at(t)("pT");
      expect(pT).toBeGreaterThanOrEqual(last - 1e-12);
      last = pT;
    }
    // Pulling back up: valve shut, tire holds, barrel drops back to the air outside.
    const bottom = at(0.8 * STROKE)("pT");
    for (const t of [1.25, 1.35, 1.45]) {
      expect(at(t)("open")).toBe(0);
      expect(at(t)("pT")).toBeCloseTo(bottom, 12);
    }
    expect(at(1.49)("P")).toBeCloseTo(1, 6);
  });

  it("conserves air: each stroke adds one barrel at 1 bar, less what stays in the bottom", () => {
    for (let k = 0; k < 8; k++) {
      const before = at(k * STROKE)("pT");
      const after = at((k + 1) * STROKE - 0.001)("pT");
      expect(after * (128 + 3)).toBeCloseTo(32 + before * 128, 6);
    }
  });

  it("fills the tire visibly over the run, with the valve opening further down each stroke", () => {
    expect(at(12)("pT")).toBeGreaterThan(4.2);
    const opensAt = [0, 2, 4, 6].map((k) => {
      const t = times.find((x) => x >= k * STROKE && at(x)("open") === 1)!;
      return at(t)("s");
    });
    for (let i = 1; i < opensAt.length; i++) expect(opensAt[i]).toBeGreaterThan(opensAt[i - 1]!);
  });

  it("meets step 1's goal only once air has gone in", () => {
    const goal = (t: number) => at(t)("pT") >= 3.1;
    expect(goal(0.58)).toBe(false);
    expect(times.filter((t) => t < STROKE).some(goal)).toBe(true);
  });

  it("puts step 2's answer pictures where the feedback says: shut above, open at the reveal", () => {
    const step = (t: number) => read(second, { t, p0: 6 });
    const same = step(0.89);
    expect(same("s")).toBeCloseTo(21.5, 0);
    expect(same("open")).toBe(0);
    expect(step(0.58)("open")).toBe(0);
    const reveal = step(1.14);
    expect(reveal("s")).toBeGreaterThan(reveal("opens"));
    expect(reveal("open")).toBe(1);
    expect(reveal("opens")).toBeGreaterThan(at(0)("opens"));
  });
});
