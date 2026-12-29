import type { ChoiceTask, EstimateTask, GoalTask, LessonStep, PredictTask, Scope, TaskState, Workspace } from "@explore/protocol";
import { record } from "./activity.ts";
import { evaluateCondition, type ValueLookup } from "./evaluate.ts";
import { invalid, notFound } from "./failure.ts";
import type { ScopeModel } from "./scope.ts";
import { formatNumber } from "./format.ts";
import { renderPlain } from "./text.ts";

type AnyTask = ChoiceTask | PredictTask | GoalTask | EstimateTask;

function stepWith<T extends AnyTask["type"]>(ws: Workspace, id: string, type: T): LessonStep & { task: Extract<AnyTask, { type: T }> } {
  const step = ws.steps[id];
  if (!step) throw notFound(`No written step "${id}".`);
  if (step.task?.type !== type) throw invalid(`Step "${id}" has no ${type} task.`);
  return step as never;
}

export function taskState(ws: Workspace, id: string): TaskState {
  const step = ws.steps[id];
  const state = ws.tasks[id];
  // Progress made on an earlier version of a rewritten step doesn't carry over.
  if (state && step && state.revision === step.revision) return state;
  return { done: !step?.task, attempts: 0, revision: step?.revision ?? 0 };
}

/** True when the learner can move on from a step: it has no task, or the task is done. */
export const isDone = (ws: Workspace, id: string): boolean => taskState(ws, id).done;

const setTask = (ws: Workspace, id: string, state: TaskState): Workspace => ({ ...ws, tasks: { ...ws.tasks, [id]: state } });

export interface Pick {
  workspace: Workspace;
  correct: boolean;
  /** False when the pick changed nothing (a prediction is final once made). */
  counted: boolean;
}

/**
 * Picks an option. A question can be tried until it's right; a prediction is
 * final, right or not.
 */
export function pickOption(ws: Workspace, id: string, index: number, scope: Scope, model: ScopeModel): Pick {
  const step = ws.steps[id];
  const type = step?.task?.type === "predict" ? "predict" : "choice";
  const { task } = stepWith(ws, id, type);
  const option = task.options[index];
  if (!option) throw notFound(`Step "${id}" has no option ${index}.`);
  const prev = taskState(ws, id);
  if (prev.done) return { workspace: ws, correct: option.correct, counted: false };
  const picked = [...(prev.picked ?? []), index];
  const done = type === "predict" || option.correct;
  let next = setTask(ws, id, { done, attempts: picked.length, picked, revision: prev.revision });
  const attempt = picked.length > 1 ? ` (attempt ${picked.length})` : "";
  const verb = type === "predict" ? "Predicted" : "Chose";
  next = record(next, {
    kind: "answered",
    target: id,
    summary: `${verb} "${option.label}" for "${renderPlain(task.prompt, scope, model)}": ${option.correct ? "right" : "not right"}${attempt}.`,
    detail: { option: index, correct: option.correct },
  });
  return { workspace: next, correct: option.correct, counted: true };
}

/** Counts a settled adjustment toward an open goal. */
export function countAttempt(ws: Workspace, id: string): Workspace {
  const prev = taskState(ws, id);
  if (prev.done || ws.steps[id]?.task?.type !== "goal") return ws;
  return setTask(ws, id, { ...prev, attempts: prev.attempts + 1 });
}

export function markMet(ws: Workspace, id: string): Workspace {
  const { task } = stepWith(ws, id, "goal");
  const prev = taskState(ws, id);
  if (prev.done) return ws;
  const attempts = Math.max(1, prev.attempts);
  const next = setTask(ws, id, { done: true, attempts, revision: prev.revision });
  return record(next, { kind: "met", target: id, summary: `Reached the goal "${task.prompt}" after ${attempts} adjustment${attempts === 1 ? "" : "s"}.`, detail: { attempts } });
}

/**
 * Whether a goal is met now. A `reach` goal is also met when the steered
 * number ran past its target since `previous`, a moment ago: something moving by itself skips over it
 * between two frames. A slider let go beyond the target isn't that (see goalNear).
 */
export function goalMet(task: GoalTask, scope: Scope, model: ScopeModel, lookup: ValueLookup, previous?: number): { met: boolean; miss?: number } {
  if (!task.reach) return { met: evaluateCondition(task.when!, lookup, scope, model) };
  const miss = model.expression(task.reach.of)(scope) - task.reach.to;
  if (!Number.isFinite(miss)) return { met: false };
  const crossed = previous !== undefined && Number.isFinite(previous) && Math.sign(miss) !== Math.sign(previous) && previous !== 0;
  return { met: Math.abs(miss) <= task.reach.within || crossed, miss };
}

/**
 * The values a met goal settles on: the task's own `snap`, or else, for a `reach` goal steered by one
 * control, that control's value where the number lands exactly on its target (so "make it 5" ends on
 * 5.00, not 4.99, even when the target falls between the control's steps or a fast drag passed it).
 */
export function snapValues(task: GoalTask, scope: Scope, model: ScopeModel, free: string[] = []): Record<string, number> {
  if (!task.snap && task.reach && free.length === 1) return exactly(task.reach, free[0]!, scope, model);
  const out: Record<string, number> = {};
  for (const [name, v] of Object.entries(task.snap ?? {})) {
    const n = typeof v === "number" ? v : model.expression(v)(scope);
    if (Number.isFinite(n)) out[name] = model.clamp(name, n);
  }
  return out;
}

/**
 * A smooth slider let go right beside the answer: as near as a hand can put it (a hundredth of its length),
 * so it counts, and settles there. One that moves in whole steps can be put exactly right, so it has to be.
 */
export function goalNear(task: GoalTask, scope: Scope, model: ScopeModel, free: string[] = []): boolean {
  if (!task.reach || free.length !== 1 || model.values[free[0]!]?.step) return false;
  return free[0]! in exactly(task.reach, free[0]!, scope, model, 1 / 100);
}

/** Solves reach.of = reach.to for one value, near where it is now (the nearest crossing within a tenth of its range). */
function exactly(reach: NonNullable<GoalTask["reach"]>, name: string, scope: Scope, model: ScopeModel, within = 1 / 10): Record<string, number> {
  const def = model.values[name];
  const x = scope[name];
  if (!def || x === undefined) return {};
  const of = model.expression(reach.of);
  const miss = (v: number) => of(model.evaluate({ ...scope, [name]: v })) - reach.to;
  const span = (def.max - def.min) * within;
  for (const d of [span / 8, span / 4, span / 2, span]) {
    for (const [lo0, hi0] of [[x - d, x], [x, x + d]] as const) {
      let lo = Math.max(def.min, lo0), hi = Math.min(def.max, hi0);
      let flo = miss(lo);
      const fhi = miss(hi);
      if (!Number.isFinite(flo) || !Number.isFinite(fhi) || Math.sign(flo) === Math.sign(fhi)) continue;
      for (let i = 0; i < 50; i++) {
        const mid = (lo + hi) / 2, fm = miss(mid);
        if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
      }
      return { [name]: (lo + hi) / 2 };
    }
  }
  return {};
}

export interface Estimate {
  workspace: Workspace;
  guess: number;
  answer: number;
  /** Within the task's tolerance. */
  close: boolean;
  /** False when it changed nothing (an estimate is final once checked). */
  counted: boolean;
}

/** Checks the learner's guess against the true value. Like a prediction, it's final, close or not. */
export function checkEstimate(ws: Workspace, id: string, scope: Scope, model: ScopeModel): Estimate {
  const { task } = stepWith(ws, id, "estimate");
  const prev = taskState(ws, id);
  const guess = scope[task.guess] ?? NaN;
  const answer = model.expression(task.answer)(scope);
  const close = Math.abs(guess - answer) <= task.within;
  if (prev.done) return { workspace: ws, guess: prev.guess ?? guess, answer: prev.answer ?? answer, close, counted: false };
  const format = model.formatOf(task.guess);
  const answerFormat = model.formatOf(task.answer) ?? format;
  let next = setTask(ws, id, { done: true, attempts: 1, guess, answer, revision: prev.revision });
  next = record(next, {
    kind: "answered",
    target: id,
    summary: `Guessed ${formatNumber(guess, format)} for "${renderPlain(task.prompt, scope, model)}"; it's ${formatNumber(answer, answerFormat)} (${close ? "close enough" : "off by " + formatNumber(Math.abs(guess - answer), format)}).`,
    detail: { guess, answer, close },
  });
  return { workspace: next, guess, answer, close, counted: true };
}
