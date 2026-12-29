import type { Workspace } from "@explore/protocol";
import { taskState } from "./tasks.ts";

/**
 * Completion records a past achievement. A met goal stays complete while
 * the learner explores. Explicit locks and submitted estimates stay fixed.
 */
export interface Hold {
  /** Whether the entire visual is held. */
  all: boolean;
  /** Values held: their controls show a lock, and no drag on the visual sets them. */
  values: string[];
}

export function holdOf(ws: Workspace, id: string): Hold {
  const step = ws.steps[id];
  const locked = step?.locked ?? [];
  const task = step?.task;
  if (task?.type === "estimate" && taskState(ws, id).done) {
    return { all: false, values: [...locked, task.guess] };
  }
  return { all: false, values: locked };
}

/** Whether the learner may set this value now (its control, or a drag on the visual). */
export const valueHeld = (hold: Hold, name: string): boolean => hold.all || hold.values.includes(name);

/** Whether a learner's change to the visual, writing these values, is held. */
export const changeHeld = (hold: Hold, writes: Record<string, number>): boolean => hold.all || Object.keys(writes).some((n) => hold.values.includes(n));

/** Whether the step's answer is held (undo and reset would take the picture away from it; Retry is the way back). */
export const answerHeld = (ws: Workspace, id: string): boolean => {
  const task = ws.steps[id]?.task;
  return task?.type === "estimate" && taskState(ws, id).done;
};
