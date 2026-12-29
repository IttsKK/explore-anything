import { ScopeModel } from "@explore/engine";
import type { LessonStep, Task, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import type { WorkspaceRuntime } from "../src/runtime/runtime.svelte.ts";
import { applyValues } from "../src/runtime/learner.ts";
import { checkGoal } from "../src/runtime/tasks.ts";

/**
 * A goal met while the learner's own Play is running earns its credit, but the run goes on
 * (a bike pump's tire kept filling past the first bar gained): it ends at its own end, or
 * when they take hold. Nothing settles a value under it, which would stop it.
 */
const goal: Task = { type: "goal", prompt: "Pump the tire past 3.1", when: "p >= 3.1", snap: { t: 0 }, feedback: "In it goes." };
const step: LessonStep = { id: "s1", title: "One", text: "", notes: [], controls: ["t"], readouts: [], changes: [], revision: 0, task: goal };

function runtime(playing: string | undefined, t: number) {
  const model = new ScopeModel({ t: { value: t, min: 0, max: 12, play: {} } }, { p: "3 + t / 10" });
  const scope = model.evaluate({ t });
  const rt = {
    workspace: { at: "s1", plan: [{ id: "s1" }], steps: { s1: step }, tasks: {}, activity: [] } as unknown as Workspace,
    model, scope, shown: scope, current: { t }, values: { get: () => undefined }, beats: { running: false, finish() {} }, dragging: new Set(),
    stage: { items: [], bindings: [] }, playing, motion: undefined as number | undefined, goalHolds: false, goalMiss: undefined, touched: true, message: undefined, flash: undefined, empty: [] as string[], registry: undefined,
    commit(ws: Workspace) {
      rt.workspace = ws;
    },
  };
  return rt as unknown as WorkspaceRuntime & { goalHolds: boolean };
}

describe("a goal met during Play", () => {
  it("earns the credit and shows Done without stopping the run", () => {
    const rt = runtime("t", 2);
    checkGoal(rt);
    expect(rt.workspace.tasks.s1?.done).toBe(true);
    expect(rt.goalHolds).toBe(true);
    expect(rt.message).toMatchObject({ tag: "Done" });
    expect(rt.playing).toBe("t");
  });

  it("leaves the played value where the run has it, even when the goal has a snap", () => {
    const rt = runtime("t", 2);
    checkGoal(rt);
    // A snap would glide t back to 0, which stops motion; the run keeps its own number.
    expect(rt.current.t).toBe(2);
    expect(rt.motion).toBeUndefined();
  });

  it("keeps the credit while the run carries on, as the picture moves past the goal", () => {
    const rt = runtime("t", 2);
    checkGoal(rt);
    rt.shown = rt.scope = rt.model.evaluate({ t: 9 });
    checkGoal(rt);
    expect(rt.workspace.tasks.s1?.done).toBe(true);
    expect(rt.playing).toBe("t");
  });

  it("does not meet a goal the run hasn't reached", () => {
    const rt = runtime("t", 0.5);
    checkGoal(rt);
    expect(rt.workspace.tasks.s1?.done).toBeUndefined();
    expect(rt.playing).toBe("t");
  });

  it("keeps the goal's feedback up while the run's own frames carry on past it", () => {
    // Was: every frame counted as the learner moving something, so a step's note replaced the
    // feedback one frame after the goal was met (the falling lesson's "Is that because it's 200 times heavier?").
    const rt = runtime("t", 2);
    checkGoal(rt);
    expect(rt.touched).toBe(false);
    applyValues(rt, { t: 2.1 }, [], { run: true });
    expect(rt.touched).toBe(false);
    expect(rt.message).toMatchObject({ tag: "Done" });
    // The learner moving something themselves still lets it go.
    applyValues(rt, { t: 5 }, []);
    expect(rt.touched).toBe(true);
  });
});
