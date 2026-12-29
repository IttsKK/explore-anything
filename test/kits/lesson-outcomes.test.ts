import { buildStage, createWorkspace, goalMet, modelOf, Registry, writeStep } from "@explore/engine";
import { expect, it } from "vitest";
import { builtInKits } from "../../server/src/kits.ts";
import boiler from "../../kits/sketch/examples/boiler.json";
import canalLock from "../../kits/sketch/examples/canal-lock.json";

it("kit sketch accepts exactly the warmest whole-degree day at which the boiler condenses", () => {
  const registry = new Registry(builtInKits);
  let workspace = createWorkspace(boiler.title, boiler.plan);
  for (const [index, step] of boiler.steps.entries()) {
    workspace = writeStep(workspace, workspace.plan[index]!.id, step, registry).workspace;
  }
  const id = workspace.plan[2]!.id;
  const task = workspace.steps[id]?.task;
  if (task?.type !== "goal") throw new Error("Expected the threshold exercise on step 3");
  const stage = buildStage(workspace, id, registry);
  const model = modelOf(stage);
  const control = stage.values.To!;
  expect(control.step).toBe(1);
  const accepted = [];
  for (let To = control.min; To <= control.max; To += control.step) {
    if (goalMet(task, model.evaluate({ To }), model, () => undefined).met) accepted.push(To);
  }
  expect(accepted).toEqual([9]);
  expect(model.evaluate({ To: 9 }).tR).toBeLessThan(130);
  expect(model.evaluate({ To: 10 }).tR).toBeGreaterThanOrEqual(130);
});

it("kit sketch closes the canal lock's lower gate before the chamber starts filling", () => {
  const registry = new Registry(builtInKits);
  let workspace = createWorkspace(canalLock.title, canalLock.plan);
  for (const [index, step] of canalLock.steps.entries()) {
    workspace = writeStep(workspace, workspace.plan[index]!.id, step, registry).workspace;
  }
  const entry = modelOf(buildStage(workspace, workspace.plan[0]!.id, registry)).evaluate();
  const filling = modelOf(buildStage(workspace, workspace.plan[1]!.id, registry)).evaluate();
  expect(entry.lowOpen).toBe(1);
  expect(filling.lowOpen).toBe(0);
  expect(filling.upOpen).toBe(0);
  expect(filling.lvl).toBe(entry.lvl);
});
