import { buildStage, createWorkspace, goalMet, modelOf, Registry, writeStep, type WriteResult } from "@explore/engine";
import type { StepDraft, Workspace } from "@explore/protocol";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import math from "../src/manifest.ts";

/**
 * The proof that lessons are built from general pieces: these example lessons
 * are plain data, exactly what an AI sends, with nothing written for their subject.
 */
const registry = new Registry([math]);
const example = (name: string) => JSON.parse(readFileSync(new URL(`../../../docs/examples/${name}.json`, import.meta.url), "utf8")) as { title: string; plan: string[]; steps: StepDraft[] };

function write(name: string): { ws: Workspace; results: WriteResult[] } {
  const lesson = example(name);
  let ws = createWorkspace(lesson.title, lesson.plan);
  const results = lesson.steps.map((step, i) => {
    const out = writeStep(ws, ws.plan[i]!.id, step, registry);
    ws = out.workspace;
    return out;
  });
  return { ws, results };
}

describe("example lessons", () => {
  for (const name of ["supply-and-demand", "shortage", "price-ceiling", "projectile", "area", "unit-circle"]) {
    it(`${name} passes every check without warnings`, () => {
      const { ws, results } = write(name);
      expect(Object.keys(ws.steps)).toHaveLength(ws.plan.length);
      expect(results.flatMap((r) => r.warnings)).toEqual([]);
    });
  }

  it("draws supply and demand live from the lesson's values", () => {
    const { ws } = write("supply-and-demand");
    const stage = buildStage(ws, "s4", registry);
    const market = stage.items[0]!.state as { points: { x: number; y: number }[]; segments: { from: { x: number }; to: { x: number } }[] };
    expect(market.points.map((p) => [p.x, p.y])).toEqual([[20, 8], [80, 8]]);
    expect([market.segments[0]!.from.x, market.segments[0]!.to.x]).toEqual([20, 80]);
    const task = ws.steps.s4!.task;
    if (task?.type !== "goal") throw new Error("step 4 is a goal");
    const model = modelOf(stage);
    expect(goalMet(task, model.evaluate({ p: 5.1 }), model, () => undefined).met).toBe(true);
  });
});
