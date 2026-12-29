import { buildStage, createWorkspace, goalMet, modelOf, Registry, resolveLive, writeStep } from "@explore/engine";
import { StepInput, type GoalTask } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { builtInKits } from "../../../server/src/kits.ts";
import lesson from "../examples/falling.json";
import { measure } from "../src/world/measure.ts";
import { runOf } from "./accuracy.test.ts";

/**
 * The falling lesson runs two drops: first in air only, then the lesson itself takes the air
 * away and puts both back at the top, paused, for the learner to play again. Neither goal may
 * be met by anything but watching that drop land: not on arriving, not by a stale landing
 * time, and (the bug this guards) not by playing in air and then switching the air off.
 */
const registry = new Registry(builtInKits);
let workspace = createWorkspace(lesson.title, lesson.plan);
const warnings: string[] = [];
for (const [i, step] of lesson.steps.entries()) {
  const res = writeStep(workspace, workspace.plan[i]!.id, StepInput.parse(step), registry);
  workspace = res.workspace;
  warnings.push(...res.warnings.map(String));
}

const stepAt = (n: number) => {
  const id = workspace.plan[n]!.id;
  const stage = buildStage(workspace, id, registry);
  const model = modelOf(stage);
  const step = workspace.steps[id]!;
  const start = Object.fromEntries(Object.entries(stage.values).map(([k, d]) => [k, d.value]));
  return { stage, model, step, start, task: step.task as GoalTask };
};

/** When each body lands, from the real run the step's world would show for `inputs`. */
function landings(n: number, inputs: Record<string, number>) {
  const { stage, model } = stepAt(n);
  const fall = stage.items.find((i) => i.id === "fall")!;
  const state = resolveLive(fall, model.evaluate(inputs), model) as { bodies: { id: string }[] };
  const run = runOf(state, 2.5);
  const at = (id: string) => measure(run, state.bodies.findIndex((b) => b.id === id), 2.5).lands!;
  return { hl: at("hammer"), fl: at("feather") };
}

const met = (n: number, values: Record<string, number>) => {
  const { model, task } = stepAt(n);
  return goalMet(task, model.evaluate(values), model, () => undefined).met;
};

describe("falling lesson", () => {
  it("writes without warnings", () => {
    expect(warnings).toEqual([]);
    expect(lesson.plan.slice(0, 2)).toEqual(["Drop them in air", "Now take the air away"]);
  });

  it("drops in air first, with no air switch to reach for", () => {
    const { step, start, task } = stepAt(0);
    expect(task.type).toBe("goal");
    expect(step.controls).toEqual(["t"]);
    expect(start.air).toBe(1);
    expect(start.t).toBe(0);
    const air = landings(0, start);
    // In air the feather is well behind the hammer.
    expect(air.fl - air.hl).toBeGreaterThan(0.8);
    // Not met on opening (landing times not yet published, or published), nor mid-fall; met once the feather lands.
    expect(met(0, { ...start, hl: 0, fl: 0 })).toBe(false);
    expect(met(0, { ...start, ...air })).toBe(false);
    expect(met(0, { ...start, ...air, t: air.hl + 0.1 })).toBe(false);
    expect(met(0, { ...start, ...air, t: air.fl })).toBe(true);
  });

  it("then takes the air away itself, back at the top and paused, for a second drop", () => {
    const after = stepAt(0);
    const air = landings(0, after.start);
    const { step, start, stage } = stepAt(1);
    expect(step.controls).toEqual(["t"]);
    expect(start.air).toBe(0);
    expect(start.t).toBe(0);
    expect(stage.values.t!.play).toBeTruthy();
    const vacuum = landings(1, start);
    expect(Math.abs(vacuum.fl - vacuum.hl)).toBeLessThan(0.02);
    // Arriving from a finished first drop: time back at 0, landing times stale (air) or fresh: not met.
    expect(met(1, { ...start, ...air })).toBe(false);
    expect(met(1, { ...start, ...vacuum })).toBe(false);
    expect(met(1, { ...start, hl: 0, fl: 0 })).toBe(false);
    // Only playing this drop to the landing meets it.
    expect(met(1, { ...start, ...vacuum, t: vacuum.fl - 0.1 })).toBe(false);
    expect(met(1, { ...start, ...vacuum, t: vacuum.fl })).toBe(true);
  });


  it("shows each landing time only once that body has landed, so the drop is worth watching", () => {
    for (const n of [0, 1]) {
      const { step, model, start } = stepAt(n);
      const drop = landings(n, start);
      const shown = (t: number) => step.readouts.map((r) => model.expression(r.of)(model.evaluate({ ...start, ...drop, t })));
      expect(shown(0).every((v) => Number.isNaN(v))).toBe(true);
      expect(shown(2.5)).toEqual([drop.hl, drop.fl]);
    }
  });
});
