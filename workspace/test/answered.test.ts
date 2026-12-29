import { ScopeModel } from "@explore/engine";
import type { LessonStep, Task, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { slotNow } from "../src/lesson/present.ts";
import { message } from "../src/runtime/message.ts";
import { canReplay } from "../src/runtime/navigation.ts";
import type { WorkspaceRuntime } from "../src/runtime/runtime.svelte.ts";
import { checkGoal, controlLocked, holdNow } from "../src/runtime/tasks.ts";

/**
 * After a task is done the learner keeps exploring: the answer stays given, the goal's
 * "That's it" never describes a picture that moved on, and Watch again never skips a gate.
 */
const goal: Task = { type: "goal", prompt: "Get p past 5", when: "p > 5", feedback: "That's it." };
const predict: Task = { type: "predict", prompt: "Which?", options: [{ label: "A", correct: true }, { label: "B", correct: false }] };
const estimate: Task = { type: "estimate", prompt: "Guess", guess: "g", answer: "3", within: 1 };

const step = (task: Task, extra: Partial<LessonStep> = {}): LessonStep => ({
  id: "s1", title: "One", text: "", notes: [], controls: ["p"], readouts: [], changes: [], revision: 0, task, ...extra,
});

function runtime(s: LessonStep, done: boolean, p: number) {
  const model = new ScopeModel({ p: { value: p, min: 0, max: 10 }, g: { value: 0, min: 0, max: 10 } }, {});
  const workspace = { at: "s1", plan: [{ id: "s1" }], steps: { s1: s }, tasks: done ? { s1: { done: true, attempts: 1, revision: 0 } } : {} } as unknown as Workspace;
  const rt = {
    workspace, model, shown: model.evaluate({ p, g: 0 }), scope: model.evaluate({ p, g: 0 }), values: { get: () => undefined },
    beats: { running: false }, dragging: new Set(), message: message("That's it.", "Done", "ok"), touched: false, goalHolds: true, revealHeld: false,
  };
  return rt as unknown as WorkspaceRuntime & { goalHolds: boolean };
}

describe("a done goal while the learner explores on", () => {
  it("keeps every control and the visual free, but not the step's own locks", () => {
    const rt = runtime(step(goal, { locked: ["iso"] }), true, 8);
    expect(holdNow(rt)).toEqual({ all: false, values: ["iso"] });
    expect(controlLocked(rt, "p")).toBe(false);
  });

  it("shows its feedback only while the picture still meets it", () => {
    const rt = runtime(step(goal), true, 8);
    checkGoal(rt);
    expect(rt.goalHolds).toBe(true);
    expect(slotNow(rt, rt.workspace.steps.s1!)).toMatchObject({ tag: "Done" });

    rt.shown = rt.model.evaluate({ p: 2, g: 0 });
    rt.touched = true;
    checkGoal(rt);
    expect(rt.goalHolds).toBe(false);
    expect(slotNow(rt, rt.workspace.steps.s1!)).toBeUndefined();
    // Still done: the credit lives in the task's state, untouched by exploring.
    expect(rt.workspace.tasks.s1?.done).toBe(true);
  });

  it("shows a note that holds instead of the stale feedback", () => {
    const rt = runtime(step(goal, { notes: [{ text: "Below five again." }] }), true, 2);
    rt.touched = true;
    checkGoal(rt);
    expect(slotNow(rt, rt.workspace.steps.s1!)).toMatchObject({ text: "Below five again." });
  });
});

describe("gates that still hold", () => {
  it("keeps a checked estimate's guess", () => {
    expect(holdNow(runtime(step(estimate), true, 0)).values).toContain("g");
  });

  it("keeps controls waiting while a prediction is open", () => {
    expect(controlLocked(runtime(step(predict), false, 0), "p")).toBe(true);
  });

  it("offers Watch again only on steps with beats, and not while a wrong prediction waits to see what happens", () => {
    const beats = [{ do: "appear", target: "a" }] as LessonStep["beats"];
    expect(canReplay(runtime(step(goal), true, 8))).toBe(false);
    const rt = runtime(step(predict, { beats }), true, 0);
    expect(canReplay(rt)).toBe(true);
    rt.revealHeld = true;
    expect(canReplay(rt)).toBe(false);
  });
});
