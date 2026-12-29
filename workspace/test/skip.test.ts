import type { LessonStep, Task, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import type { WorkspaceRuntime } from "../src/runtime/runtime.svelte.ts";
import { recapOf } from "../src/lesson/recap.ts";
import { canSkip, skip } from "../src/runtime/navigation.ts";

const goal: Task = { type: "goal", prompt: "Pump it up", when: "p >= 3", feedback: "In it goes." };
const step = (id: string, task?: Task) => ({ id, title: `Step ${id}`, text: "", notes: [], controls: [], readouts: [], changes: [], revision: 0, ...(task ? { task } : {}) }) as LessonStep;

function runtime(steps: LessonStep[], plan = steps.map((s) => s.id), at = plan[0]!) {
  const rt = {
    view: "step",
    direction: 0,
    workspace: { title: "Pumps", at, plan: plan.map((id) => ({ id, title: id })), steps: Object.fromEntries(steps.map((s) => [s.id, s])), tasks: {}, activity: [] } as unknown as Workspace,
    commit(ws: Workspace) {
      rt.workspace = ws;
    },
  };
  return rt as unknown as WorkspaceRuntime;
}

describe("Skip", () => {
  it("is offered only while a step's task is undone and there's somewhere to go", () => {
    expect(canSkip(runtime([step("a", goal), step("b")]))).toBe(true);
    expect(canSkip(runtime([step("a"), step("b")]))).toBe(false);
    // The next step is still being written.
    expect(canSkip(runtime([step("a", goal)], ["a", "b"]))).toBe(false);
    // A single picture has nowhere to skip to.
    expect(canSkip(runtime([step("a", goal)]))).toBe(false);
    const done = runtime([step("a", goal), step("b")]);
    done.workspace = { ...done.workspace, tasks: { a: { done: true, attempts: 1, revision: 0 } } };
    expect(canSkip(done)).toBe(false);
  });

  it("leaves the task open and tells the AI, all the way to the recap", () => {
    const rt = runtime([step("a"), step("b", goal)], ["a", "b"], "b");
    skip(rt);
    expect(rt.view).toBe("recap");
    expect(rt.workspace.tasks.b?.done).not.toBe(true);
    expect(rt.workspace.activity[0]!.summary).toBe('Skipped step 2, "Step b", without doing its task.');
    expect(recapOf(rt.workspace)).toMatchObject({ kicker: "End of the lesson", complete: false, meta: "2 steps · 1 skipped" });
    expect(recapOf(rt.workspace).lines.map((l) => l.mark)).toEqual(["done", "open"]);
  });
});
