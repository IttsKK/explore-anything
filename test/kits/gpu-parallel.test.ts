import { buildStage, createWorkspace, modelOf, Registry, writeStep } from "@explore/engine";
import { StepInput } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { builtInKits } from "../../server/src/kits.ts";
import gpu from "../../kits/sketch/examples/gpu-parallel.json";

/** The whole lesson as written, and the GPU showcase's model at its first step, for any lane count and moment. */
function lesson() {
  const registry = new Registry(builtInKits);
  let workspace = createWorkspace(gpu.title, gpu.plan);
  const warnings: string[][] = [];
  for (const [i, step] of gpu.steps.entries()) {
    const written = writeStep(workspace, workspace.plan[i]!.id, step, registry);
    workspace = written.workspace;
    warnings.push(written.warnings ?? []);
  }
  const stageAt = (i: number) => buildStage(workspace, workspace.plan[i]!.id, registry);
  return { warnings, stageAt, run: modelOf(stageAt(0)) };
}

/** The first step alone, as the server serves the showcase to other lessons. */
function standalone() {
  const registry = new Registry(builtInKits);
  const workspace = createWorkspace(gpu.title, gpu.plan.slice(0, 1));
  return writeStep(workspace, workspace.plan[0]!.id, gpu.steps[0]!, registry);
}

describe("kit sketch GPU showcase", () => {
  const { warnings, stageAt, run } = lesson();

  it("walks the explanation, setup and batches, the finish and free play, every step writing cleanly", () => {
    expect(gpu.plan).toHaveLength(4);
    expect(gpu.steps).toHaveLength(4);
    for (const step of gpu.steps) expect(() => StepInput.strict().parse(step)).not.toThrow();
    expect(warnings).toEqual([[], [], [], []]);
  });

  it("keeps the first step a standalone scene with lanes and time", () => {
    const first = gpu.steps[0]!;
    expect(first.controls).toEqual(["W", "t"]);
    expect(first.changes.some((c) => c.do === "add")).toBe(true);
    expect(standalone().warnings ?? []).toEqual([]);
  });

  it("explains CPU, GPU and lanes in words before asking for anything", () => {
    const first = gpu.steps[0]!.text;
    const lane = first.indexOf("**lanes**");
    expect(first.indexOf("A CPU")).toBeGreaterThanOrEqual(0);
    expect(first.indexOf("A GPU")).toBeGreaterThan(first.indexOf("A CPU"));
    expect(lane).toBeGreaterThan(first.indexOf("A GPU"));
    // "lane" is defined before the step uses it anywhere else, and before it asks the learner to act.
    expect(first.toLowerCase().indexOf("lane")).toBe(lane + 2);
    expect(first.indexOf("Press play")).toBeGreaterThan(lane);
  });

  it("never makes the learner answer or reach a goal to move on", () => {
    for (const step of gpu.steps) expect((step as { task?: unknown }).task).toBeUndefined();
  });

  it("lets the learner tap the drawing's parts for more, with every part drawn", () => {
    const parse = (step: number) => {
      const add = gpu.steps[step]!.changes.find((c) => c.do === "add") as { items: { state: { shapes: { id: string }[]; details: { title: string; text: string; parts: string[] }[] } }[] };
      return add.items[0]!.state;
    };
    const race = parse(0);
    const ids = new Set(race.shapes.map((x) => x.id));
    expect(race.details.map((d) => d.title)).toEqual(["CPU core", "GPU lanes", "Setup", "Time bars", "Batches", "Speed-up"]);
    for (const d of race.details) for (const id of d.parts) expect(ids.has(id)).toBe(true);
    // The details stay true whatever the lane count: no numbers that only fit 96 lanes.
    for (const d of race.details) expect(d.text).not.toMatch(/\b(96|12\.8|20 ticks)\b/);
    // Steps only move the glow; the parts to explore stay on every step.
    for (const i of [1, 2, 3]) expect((stageAt(i).items.find((x) => x.id === "race")!.state as { details: unknown[] }).details).toHaveLength(6);
    expect((stageAt(1).items.find((x) => x.id === "race")!.state as { focus: string[] }).focus).toEqual(["setupTrack", "gpuGrid"]);
  });

  it("lets the learner start each race instead of autoplaying it", () => {
    for (const step of gpu.steps) expect((step as { beats?: { do: string }[] }).beats?.some((b) => b.do === "move" || b.do === "count") ?? false).toBe(false);
    expect(stageAt(0).values.t).toMatchObject({ value: 0, max: 256 });
  });

  it("slows time to the first waves, then returns to the full race", () => {
    expect(stageAt(1).values.t).toMatchObject({ value: 0, max: 24, play: { seconds: 6 } });
    expect(stageAt(1).values.W!.value).toBe(96);
    expect(stageAt(2).values.t).toMatchObject({ value: 20, max: 256 });
    expect(stageAt(3).values.t).toMatchObject({ value: 256, max: 256 });
    expect(stageAt(3).values.W!.value).toBe(96);
  });

  it("pictures the wave question's answers truthfully", () => {
    expect(run.evaluate({ W: 96, t: 12 })).toMatchObject({ cpuDone: 12, gpuDone: 96 });
    expect(run.evaluate({ W: 96, t: 16 }).gpuDone).toBe(192);
    expect(run.evaluate({ W: 96, t: 11 }).gpuDone).toBe(0);
  });

  it("only counts 128 lanes or more as finishing in 16 ticks", () => {
    expect(run.evaluate({ W: 127 }).gpuT).toBe(20);
    expect(run.evaluate({ W: 128 }).gpuT).toBe(16);
  });

  it("opens on a partly idle last wave: 96 lanes, 3 waves, 20 ticks, 12.8x", () => {
    const v = run.evaluate({ W: 96, t: 256 });
    expect(v.waves).toBe(3);
    expect(v.lastWave).toBe(64);
    expect(v.gpuT).toBe(20);
    expect(v.speed).toBeCloseTo(12.8);
    expect(v.busy).toBeCloseTo(256 / 288);
    expect(v.cpuDone).toBe(256);
    expect(v.gpuDone).toBe(256);
  });

  it("gains nothing from extra lanes until the wave count drops", () => {
    expect(run.evaluate({ W: 128 }).gpuT).toBe(run.evaluate({ W: 255 }).gpuT);
    expect(run.evaluate({ W: 256 }).gpuT).toBeLessThan(run.evaluate({ W: 255 }).gpuT as number);
    expect(run.evaluate({ W: 256 }).busy).toBe(1);
  });

  it("loses to the one CPU core with too few lanes", () => {
    expect(run.evaluate({ W: 3 }).gpuT).toBeGreaterThan(256);
    expect(run.evaluate({ W: 4 }).gpuT).toBeGreaterThan(256);
    expect(run.evaluate({ W: 5 }).gpuT).toBeLessThan(256);
  });

  it("finishes pixels a whole wave at a time, after setup", () => {
    expect(run.evaluate({ W: 96, t: 8 }).gpuDone).toBe(0);
    expect(run.evaluate({ W: 96, t: 11.9 }).gpuDone).toBe(0);
    expect(run.evaluate({ W: 96, t: 12 }).gpuDone).toBe(96);
    expect(run.evaluate({ W: 96, t: 9 }).gpuBusy).toBe(96);
    expect(run.evaluate({ W: 96, t: 16 }).gpuDone).toBe(192);
    expect(run.evaluate({ W: 96, t: 100 }).cpuDone).toBe(100);
  });
});
