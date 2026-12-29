import type { Workspace } from "@explore/protocol";
import { record } from "./activity.ts";
import { chapterPlan, stepNumber } from "./workspace.ts";
import { taskState } from "./tasks.ts";

/**
 * What the learner has done in a lesson, as the outline shows it: which steps
 * they've finished, which changed since they saw them, and starting again.
 */

/** Notes that the learner has had this version of a step on screen. */
export function markViewed(ws: Workspace, id: string): Workspace {
  const step = ws.steps[id];
  if (!step || ws.viewed?.[id] === step.revision) return ws;
  return { ...ws, viewed: { ...ws.viewed, [id]: step.revision } };
}

/** A step the learner had seen, rewritten since. A step rewritten before they ever saw it is just new. */
export function wasUpdated(ws: Workspace, id: string): boolean {
  const step = ws.steps[id];
  const seen = ws.viewed?.[id];
  return step !== undefined && seen !== undefined && step.revision > seen;
}

/**
 * A step is finished once its task is done, or, without a task, once the
 * learner has seen it as it is now or gone past it. Like a task's answer,
 * seeing a step doesn't carry over to a rewrite of it.
 */
export function isFinished(ws: Workspace, id: string): boolean {
  const step = ws.steps[id];
  if (!step) return false;
  if (step.task) return taskState(ws, id).done;
  if (ws.viewed?.[id] === step.revision) return true;
  const here = ws.plan.findIndex((p) => p.id === ws.at);
  return ws.plan.findIndex((p) => p.id === id) < here;
}

/** Every step of the chapter is written and finished. */
export function chapterFinished(ws: Workspace, chapter: string): boolean {
  const steps = chapterPlan(ws, chapter);
  return steps.length > 0 && steps.every((p) => isFinished(ws, p.id));
}

/** True once the learner has done anything worth starting over from. */
export function hasProgress(ws: Workspace): boolean {
  return Object.keys(ws.tasks).length > 0 || (ws.plan[0] !== undefined && ws.plan[0].id !== ws.at);
}

/** Clears every answer and goes back to the first step. The steps themselves stay as written. */
export function startOver(ws: Workspace): Workspace {
  const first = ws.plan.find((p) => p.id in ws.steps)?.id ?? ws.at;
  const fresh: Workspace = { ...ws, tasks: {}, viewed: {}, at: first };
  return record(fresh, { kind: "reset", target: first, summary: "Started the lesson over: answers cleared, back to step 1." });
}

/** Clears one step's answer so the learner can try its task again. */
export function retryStep(ws: Workspace, id: string): Workspace {
  const step = ws.steps[id];
  if (!step?.task) return ws;
  const tasks = { ...ws.tasks };
  delete tasks[id];
  return record({ ...ws, tasks }, { kind: "reset", target: id, summary: `Cleared their answer to step ${stepNumber(ws, id)} ("${step.title}") to try it again.` });
}
