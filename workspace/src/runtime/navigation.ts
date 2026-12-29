import { beatsPlay, buildStage, chapterOf, chapterPlan, chaptersOf, goTo, goalMet, isDone, modelOf, record, stepNumber, taskState } from "@explore/engine";
import type { Stage } from "@explore/protocol";
import { stopMotion } from "./motion.ts";
import { showOverlays } from "./tasks.ts";
import type { WorkspaceRuntime } from "./runtime.svelte.ts";

const STAGGER = 400;

/**
 * Starts a step: rebuilds its visual from the lesson, puts every value where
 * the step sets it, and clears what the learner did in the step before.
 * New components draw in one after another; ones that stay animate to their new state.
 * A preview rebuilds the step without leaving the outline or recap.
 */
export function enter(rt: WorkspaceRuntime, id: string, { quiet = false, preview = false, replay = false }: { quiet?: boolean; preview?: boolean; replay?: boolean } = {}): void {
  const moved = rt.workspace.at !== id;
  stopMotion(rt);
  rt.direction = moved ? Math.sign(indexOf(rt, id) - indexOf(rt)) || 1 : 0;
  let ws = goTo(rt.workspace, id);
  if (moved && !quiet) ws = record(ws, { kind: "moved", target: id, summary: `Went to ${ws.figures ? "figure" : "step"} ${stepNumber(ws, id)}: "${ws.steps[id]!.title}".` });
  const stage = buildStage(ws, id, rt.registry);
  const fresh = stagger(rt, rt.stage, stage);
  rt.entry = stage;
  rt.builtFor = id;
  rt.model = modelOf(stage);
  rt.current = Object.fromEntries(Object.entries(stage.values).map(([n, d]) => [n, d.value]));
  rt.stage = stage;
  rt.touched = false;
  rt.dirty = false;
  rt.acted = false;
  rt.heldUntilSettled = false;
  rt.empty = Object.keys(stage.values).filter(name => stage.values[name]?.measured);
  rt.guessed = false;
  // Starting the same step's picture again (reset, Watch again) keeps where its task stands: a
  // prediction picked but not locked in stays picked, and after a wrong prediction what really
  // happens still waits for "See what happens". Moving, Retry and a rewrite clear them.
  const task = rt.workspace.steps[id]?.task;
  const done = isDone(rt.workspace, id);
  const options = task?.type === "predict" ? task.options.length : 0;
  rt.chosen = !moved && !done && rt.chosen !== undefined && rt.chosen < options ? rt.chosen : undefined;
  const waiting = !moved && rt.revealHeld && done && task?.type === "predict";
  rt.revealHeld = waiting;
  const said = waiting ? rt.message : undefined;
  rt.history.clear();
  rt.dragging.clear();
  if (!preview) {
    rt.view = "step";
    rt.started = true;
    rt.noteViewed(id);
  }
  // What the step starts with is the AI's doing; only what the learner changes from here is news.
  rt.rebase(stage.items.map((i) => i.id));
  ws = { ...ws, lastSeen: { ...ws.lastSeen, ...rt.current } };
  rt.commit(ws);
  const goal = task?.type === "goal" ? goalMet(task, rt.model.evaluate(rt.current), rt.model, rt.values.get) : undefined;
  rt.goalMiss = goal?.miss;
  rt.goalHolds = goal?.met ?? true;
  // Its beats play the first time it's on screen (or on Watch again); otherwise it opens finished.
  rt.beats.open(ws.steps[id]?.beats, stage, replay || (beatsPlay(ws, id) && !preview), fresh);
  rt.message = said;
  // A wrong prediction still waiting to see what happens shows the picked answer's picture again, so its feedback still fits.
  if (waiting && task?.type === "predict") showOverlays(rt, task.options[taskState(ws, id).picked?.at(-1) ?? -1]?.shows ?? []);
}

/**
 * Watch again: plays the step's beats again, from the step as written. Only the picture starts
 * over; an answer already given stays given (Retry is the way to answer again).
 */
export function replay(rt: WorkspaceRuntime): void {
  if (canReplay(rt)) enter(rt, rt.workspace.at, { quiet: true, replay: true });
}

/** The step has beats to watch again, and nothing waits on the picture as it is (a wrong prediction's "See what happens"). */
export function canReplay(rt: WorkspaceRuntime): boolean {
  return !!rt.workspace.steps[rt.workspace.at]?.beats?.length && !rt.revealHeld;
}

/** Components new to this step draw in one after another; the first is brought into view. Returns their ids. */
function stagger(rt: WorkspaceRuntime, before: Stage, after: Stage): string[] {
  const old = new Set(before.items.map((i) => i.id));
  const added = after.items.filter((i) => !old.has(i.id));
  for (const id of old) if (!after.items.some((i) => i.id === id)) rt.removeItem(id);
  added.forEach((item, i) => rt.enterDelays.set(item.id, i * STAGGER));
  const first = added[0];
  if (first) rt.focus = { id: first.id, stamp: Date.now() };
  return added.map((i) => i.id);
}

const indexOf = (rt: WorkspaceRuntime, id = rt.workspace.at) => rt.workspace.plan.findIndex((p) => p.id === id);

export function canGoBack(rt: WorkspaceRuntime): boolean {
  const prev = rt.workspace.plan[indexOf(rt) - 1];
  return prev !== undefined && prev.id in rt.workspace.steps;
}

export function back(rt: WorkspaceRuntime): void {
  const prev = rt.workspace.plan[indexOf(rt) - 1];
  if (prev && prev.id in rt.workspace.steps) enter(rt, prev.id);
}

/** Moves on: to the next step, or to the recap after a chapter's last step. */
export function next(rt: WorkspaceRuntime): void {
  const ws = rt.workspace;
  const chapter = chapterOf(ws, ws.at);
  const steps = chapterPlan(ws, chapter.id);
  if (steps.at(-1)?.id === ws.at) return finish(rt);
  const following = ws.plan[indexOf(rt) + 1];
  if (following && following.id in ws.steps) enter(rt, following.id);
}

/** The step has a task still to do, and somewhere to go on to without doing it. */
export function canSkip(rt: WorkspaceRuntime): boolean {
  const ws = rt.workspace;
  if (rt.view !== "step" || ws.plan.length < 2 || !(ws.at in ws.steps) || isDone(ws, ws.at)) return false;
  const following = ws.plan[indexOf(rt) + 1];
  return chapterPlan(ws, chapterOf(ws, ws.at).id).at(-1)?.id === ws.at || (following !== undefined && following.id in ws.steps);
}

/** Moves on without doing the step's task: it stays open (never counted as done), and the AI hears it was skipped. */
export function skip(rt: WorkspaceRuntime): void {
  if (!canSkip(rt)) return;
  const { workspace: ws } = rt;
  rt.commit(record(ws, { kind: "moved", target: ws.at, summary: `Skipped step ${stepNumber(ws, ws.at)}, "${ws.steps[ws.at]!.title}", without doing its task.` }));
  next(rt);
}

/** Ends a chapter: the recap shows what the learner worked out, and the AI hears they got there. */
function finish(rt: WorkspaceRuntime): void {
  stopMotion(rt);
  const ws = rt.workspace;
  const chapters = chaptersOf(ws);
  const chapter = chapterOf(ws, ws.at);
  const last = chapters.at(-1)!.id === chapter.id;
  const what = chapters.length === 1 ? "the lesson" : `chapter "${chapter.title}"`;
  const then = last ? " If they ask to keep going, add a chapter with add_chapter." : "";
  rt.direction = 1;
  rt.view = "recap";
  rt.commit(record(ws, { kind: "finished", target: chapter.id, summary: `Finished ${what}.${then}` }));
}

/**
 * The chapter after the one the learner is in, if there is one, and the step
 * to open there: where they left it when this chapter was a side trip from it
 * (returning: true), otherwise its first.
 */
export function nextChapter(rt: WorkspaceRuntime): { id: string; title: string; first: string | undefined; returning: boolean } | undefined {
  const ws = rt.workspace;
  const chapters = chaptersOf(ws);
  const own = chapterOf(ws, ws.at);
  const following = chapters[chapters.findIndex((c) => c.id === own.id) + 1];
  if (!following) return undefined;
  const steps = chapterPlan(ws, following.id);
  const back = own.from !== undefined && steps.some((p) => p.id === own.from) ? own.from : undefined;
  const first = back ?? steps[0]?.id;
  return { ...following, first: first && first in ws.steps ? first : undefined, returning: back !== undefined };
}

/** From the outline: back to where the learner was, or into a chosen step. */
export function start(rt: WorkspaceRuntime, id = rt.workspace.at): void {
  if (!(id in rt.workspace.steps)) return;
  if (id !== rt.builtFor) return enter(rt, id);
  // Built as a preview while the outline showed: its first time on screen is now.
  if (beatsPlay(rt.workspace, id) && !rt.dirty) return enter(rt, id, { quiet: true, replay: true });
  rt.view = "step";
  rt.started = true;
  rt.noteViewed(id);
}
