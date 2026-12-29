import { applyChanges, checkEstimate, holdOf, taskState, formatNumber, goalMet, goalNear, markMet, pickOption, resolveItems, setValues, snapValues, type Hold } from "@explore/engine";
import type { Overlay } from "@explore/protocol";
import { message } from "./message.ts";
import { glide, LIVE } from "./motion.ts";
import type { WorkspaceRuntime } from "./runtime.svelte.ts";

/** Confirms the step's goal once it holds, settles the values on the answer and celebrates quietly. */
export function checkGoal(rt: WorkspaceRuntime): void {
  const ws = rt.workspace;
  const task = ws.steps[ws.at]?.task;
  if (task?.type !== "goal") return;
  // Done stays done (the credit is kept) while the learner explores on; only whether the
  // picture still shows the goal changes, so its "That's it" never talks about a picture that moved on.
  if (ws.tasks[ws.at]?.done) {
    if (!rt.beats.running) rt.goalHolds = goalMet(task, rt.shown, rt.model, rt.values.get).met;
    return;
  }
  // A live scene runs by itself and plays its own demonstration. Until the learner has done something, nothing it reports is their doing.
  if (rt.touring || (!rt.dirty && !rt.acted && rt.stage.items.some((i) => i.kind === LIVE))) return;
  // Mid-drag the goal waits: it's met when the learner lets go there (learner.ts). Beats running values never meet it.
  // Where it was before they took hold is forgotten: sliding past the answer and stopping somewhere else isn't finding it.
  if (rt.dragging.size) rt.goalMiss = undefined;
  if (rt.dragging.size || rt.beats.running) return;
  // An empty value (rt.shown: "—") never meets a goal on its old number.
  const { met, miss } = goalMet(task, rt.shown, rt.model, rt.values.get, rt.goalMiss);
  rt.goalMiss = miss;
  if (!met && !(rt.dirty && !rt.playing && goalNear(task, rt.scope, rt.model, ws.steps[ws.at]!.controls))) return;
  // A run the learner started carries on past the goal (the credit is earned, the picture keeps
  // teaching); it ends at its own end, or when they take hold. Settling values would stop it.
  const snap = rt.playing ? {} : snapValues(task, rt.scope, rt.model, ws.steps[ws.at]!.controls);
  if (Object.keys(snap).length) glide(rt, snap);
  // Only a gesture still under way has a rest to ignore; a click or key that met it is over, so the next one counts.
  if (rt.dragging.size) rt.heldUntilSettled = true;
  rt.commit(markMet(rt.workspace, ws.at));
  rt.goalHolds = true;
  rt.message = message(task.feedback ?? "That's it.", "Done", "ok");
  rt.touched = false;
  rt.flash = { ids: rt.stage.items.map((i) => i.id), stamp: Date.now() };
}

/**
 * Clicking an answer: a question's answer counts at once (they can try again), but a
 * prediction is final, so it's only chosen until the learner locks it in.
 */
export function choose(rt: WorkspaceRuntime, index: number): void {
  const task = rt.workspace.steps[rt.workspace.at]?.task;
  if (task?.type === "predict") rt.chosen = rt.chosen === index ? undefined : index;
  else pick(rt, index);
}

/** Locks in the chosen prediction, and what really happens plays out. */
export function lockIn(rt: WorkspaceRuntime): void {
  if (rt.chosen === undefined) return;
  const index = rt.chosen;
  rt.chosen = undefined;
  pick(rt, index);
}

/**
 * Picks an answer. The visual shows what that answer would mean, starting from the
 * step as written. For a prediction, what really happens follows: straight away when
 * they got it. When they didn't, their answer's picture stays, with its feedback, until
 * they ask to see what really happens (seeWhatHappens), so the words and the picture
 * always talk about the same thing.
 */
export function pick(rt: WorkspaceRuntime, index: number): void {
  const ws = rt.workspace;
  const task = ws.steps[ws.at]?.task;
  if (task?.type !== "choice" && task?.type !== "predict") return;
  const outcome = pickOption(ws, ws.at, index, rt.scope, rt.model);
  if (!outcome.counted) return;
  rt.commit(outcome.workspace);
  const option = task.options[index]!;
  const predict = task.type === "predict";
  const shows = option.shows ?? [];
  const reveal = predict ? (task.reveal ?? []) : [];
  if (predict && !option.correct && reveal.length) {
    showOverlays(rt, shows);
    rt.revealHeld = true;
  } else showOverlays(rt, [...shows, ...reveal]);
  const tag = option.correct ? (predict ? "You got it" : "Right") : predict ? "Not quite" : "Try again";
  rt.message = message(option.feedback ?? (option.correct ? "That's right." : "Not this one."), tag, option.correct ? "ok" : "warn");
  rt.touched = false;
}

/** After a wrong prediction: what really happens plays, and the right answer's feedback says why. */
export function seeWhatHappens(rt: WorkspaceRuntime): void {
  const task = rt.workspace.steps[rt.workspace.at]?.task;
  rt.revealHeld = false;
  if (task?.type !== "predict") return;
  // A motion the wrong answer already played (time run to the end) starts over, so the truth plays out too.
  const live = { model: rt.model, scope: rt.scope };
  const played = (task.reveal ?? []).flatMap((o) => (o.do === "set" ? Object.keys(setValues(o.values, live)) : [])).filter((n) => rt.model.values[n]?.play);
  if (played.length) rt.current = { ...rt.current, ...Object.fromEntries(played.map((n) => [n, rt.entry.values[n]?.value ?? rt.model.values[n]!.min])) };
  showOverlays(rt, task.reveal ?? [], { from: "now" });
  const right = task.options.find((o) => o.correct);
  rt.message = message(right ? `**${right.label}.** ${right.feedback ?? ""}`.trim() : "Here's what really happens.", "What happens", "ok");
}

/**
 * Checks the learner's estimate, then plays out the real answer beside it.
 * The guess stays where they put it, so both can be seen together.
 */
export function checkGuess(rt: WorkspaceRuntime): void {
  const ws = rt.workspace;
  const task = ws.steps[ws.at]?.task;
  if (task?.type !== "estimate") return;
  const outcome = checkEstimate(ws, ws.at, rt.scope, rt.model);
  if (!outcome.counted) return;
  rt.commit(outcome.workspace);
  showOverlays(rt, task.reveal ?? [], { from: "now" });
  const off = Math.abs(outcome.guess - outcome.answer);
  const tag = off <= task.within / 4 ? "Spot on" : outcome.close ? "Close" : "Not quite";
  const fallback = outcome.close ? "Close enough." : `Off by ${formatNumber(off, rt.model.formatOf(task.guess))}.`;
  rt.message = message(task.feedback ?? fallback, tag, outcome.close ? "ok" : "warn");
  rt.touched = false;
}

/**
 * Shows overlays on the visual: from the step as written (each answer picked
 * starts fresh, not on top of the last), or from how things are now. Values glide there.
 */
export function showOverlays(rt: WorkspaceRuntime, overlays: Overlay[], { from = "entry" }: { from?: "entry" | "now" } = {}, done?: () => void): void {
  if (!overlays.length) return done?.();
  try {
    const updates = overlays.filter((o) => o.do === "update");
    const base = from === "entry" ? rt.entry.items : rt.stage.items;
    const items = updates.length ? applyChanges({ ...rt.entry, items: base }, updates, rt.registry).stage.items : base;
    const start = from === "entry" ? Object.fromEntries(Object.entries(rt.entry.values).map(([n, d]) => [n, d.value])) : rt.current;
    const live = { model: rt.model, scope: rt.scope };
    const sets = overlays.flatMap((o) => (o.do === "set" ? Object.entries(setValues(o.values, live)) : []));
    const target = { ...start, ...Object.fromEntries(sets.map(([n, v]) => [n, rt.model.clamp(n, v)])) };
    rt.stage = { ...rt.stage, items: resolveItems(items, rt.scope, rt.model, rt.registry) };
    glide(rt, target, done);
  } catch (e) {
    console.warn("[exa] couldn't show that on the visual:", e);
  }
}

/**
 * What the step on screen holds still (engine holdOf): one rule, the same in every kit. Reactive.
 * A done goal holds nothing, so the learner explores on without losing it; a step's `locked`
 * values and a checked estimate's guess stay put. (A prediction or estimate still waiting holds
 * what would give it away: controlLocked, spoilsPrediction.)
 */
export function holdNow(rt: WorkspaceRuntime): Hold {
  return holdOf(rt.workspace, rt.workspace.at);
}

/** Is the step's task waiting on a prediction or an estimate? What would give it away waits too. */
export function awaitingPrediction(rt: WorkspaceRuntime): boolean {
  const ws = rt.workspace;
  const type = ws.steps[ws.at]?.task?.type;
  return (type === "predict" || type === "estimate") && !taskState(ws, ws.at).done;
}

/** The answer the learner has tapped or given, counted from 1; 0 for none. */
export function answerTapped(rt: WorkspaceRuntime): number {
  const ws = rt.workspace;
  const task = ws.steps[ws.at]?.task;
  if (task?.type !== "choice" && task?.type !== "predict") return 0;
  return (rt.chosen ?? taskState(ws, ws.at).picked?.at(-1) ?? -1) + 1;
}

/** Whether a value's control waits: all of them during a prediction; all but the guess during an estimate. */
export function controlLocked(rt: WorkspaceRuntime, name: string): boolean {
  if (!awaitingPrediction(rt)) return false;
  const task = rt.workspace.steps[rt.workspace.at]!.task!;
  return task.type !== "estimate" || task.guess !== name;
}

/**
 * Whether a learner's change to a part would give a pending prediction away: during a
 * prediction, a part the reveal or an answer will change (or a value they will set) waits,
 * like the controls do, so clicking a switch can't show the answer before they commit.
 */
export function spoilsPrediction(rt: WorkspaceRuntime, id: string, writes: Record<string, number>): boolean {
  if (!awaitingPrediction(rt)) return false;
  const task = rt.workspace.steps[rt.workspace.at]!.task!;
  if (task.type !== "predict" && task.type !== "estimate") return false;
  const names = Object.keys(writes);
  if (task.type === "estimate" && names.length && names.every((n) => n === task.guess)) return false;
  const overlays: Overlay[] = [...(task.reveal ?? []), ...(task.type === "predict" ? task.options.flatMap((o) => o.shows ?? []) : [])];
  return overlays.some((o) => (o.do === "set" ? Object.keys(o.values).some((n) => n in writes) : o.patches.some((p) => p.id === id)));
}
