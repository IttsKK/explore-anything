import { StepInput, type PlannedChapter, type Chapter, type ChapterPosition, type LessonStep, type PlanEntry, type Stage, type StepDraft, type Workspace } from "@explore/protocol";
import { checkBeats } from "./beats.ts";
import { Failure, invalid, notFound } from "./failure.ts";
import { assertFigurePlan, assertNotFigures, checkFigure, isFigures } from "./figures.ts";
import { nextId, workspaceId } from "./ids.ts";
import { paceWarnings } from "./pace.ts";
import { prepareInteraction, reviseDraft } from "./authoring.ts";
import { checkStep } from "./quality.ts";
import { issuesOf } from "./validate.ts";
import type { Registry } from "./registry.ts";
import { applyChanges, emptyStage, modelOf, stageBefore, stepsThrough } from "./stage.ts";

/** A new lesson, or (figures) a figure set: each planned step a figure. The plan is step titles, or chapters of them. */
export function createWorkspace(title: string, plan: readonly string[] | readonly PlannedChapter[], { figures = false, practice = false, topic, now = new Date() }: { practice?: boolean; figures?: boolean; topic?: string; now?: Date } = {}): Workspace {
  const parts = plan.every((p) => typeof p === "string") ? [{ title, steps: plan }] : (plan as readonly PlannedChapter[]);
  const [only] = parts;
  // One chapter is the lesson itself, whatever it was called.
  const chapters = parts.map((p, i): Chapter => ({ id: `c${i + 1}`, title: parts.length === 1 ? title : p.title, ...(practice && i === parts.length - 1 ? { practice } : {}) }));
  if (figures) {
    if (parts.length > 1) throw invalid("An explainer has no chapters: plan 1 to 3 pictures.");
    assertFigurePlan(only!.steps.length);
  }
  const at = now.toISOString();
  const entries = parts.flatMap((p, c) => p.steps.map((t) => ({ title: t, chapter: `c${c + 1}` }))).map((e, i): PlanEntry => ({ id: `s${i + 1}`, ...e }));
  return { id: workspaceId(now), title, ...(figures ? { figures: true } : {}), ...(topic ? { topic } : {}), createdAt: at, updatedAt: at, plan: entries, chapters, steps: {}, at: entries[0]?.id ?? "s1", tasks: {}, activity: [], readCursor: 0, lastSeen: {} };
}

/** The lesson's chapters (one, named after the lesson, for lessons saved before chapters). */
export function chaptersOf(ws: Workspace): Chapter[] {
  return ws.chapters?.length ? ws.chapters : [{ id: "c1", title: ws.title }];
}

/** The chapter a step belongs to. */
export function chapterOf(ws: Workspace, id: string): Chapter {
  const chapters = chaptersOf(ws);
  const own = ws.plan.find((p) => p.id === id)?.chapter;
  return chapters.find((c) => c.id === own) ?? chapters[0]!;
}

/** The plan entries in one chapter, in order. */
export function chapterPlan(ws: Workspace, chapter: string): PlanEntry[] {
  const first = chaptersOf(ws)[0]!.id;
  return ws.plan.filter((p) => (p.chapter ?? first) === chapter);
}

const touch = (ws: Workspace): Workspace => ({ ...ws, updatedAt: new Date().toISOString() });

export function planEntry(ws: Workspace, id: string): PlanEntry {
  const entry = ws.plan.find((p) => p.id === id);
  if (!entry) throw notFound(`No step "${id}" in the plan. Steps: ${ws.plan.map((p) => p.id).join(", ")}.`);
  return entry;
}

export const stepNumber = (ws: Workspace, id: string): number => ws.plan.findIndex((p) => p.id === id) + 1;

/** Adds planned steps after `after` (default: where the learner is). Returns their ids. */
export function addSteps(ws: Workspace, titles: readonly string[], after = ws.at): { workspace: Workspace; ids: string[] } {
  planEntry(ws, after);
  if (isFigures(ws)) assertFigurePlan(ws.plan.length + titles.length);
  const taken = ws.plan.map((p) => p.id);
  const added: PlanEntry[] = [];
  // They join the chapter of the step they follow.
  const chapter = ws.plan.find((p) => p.id === after)?.chapter;
  for (const title of titles) {
    const id = nextId("s", [...taken, ...added.map((a) => a.id)]);
    added.push({ id, title, added: true, ...(chapter ? { chapter } : {}) });
  }
  const index = ws.plan.findIndex((p) => p.id === after) + 1;
  const plan = [...ws.plan.slice(0, index), ...added, ...ws.plan.slice(index)];
  return { workspace: touch({ ...ws, plan }), ids: added.map((a) => a.id) };
}

/**
 * Starts a new chapter with its own planned steps: before the learner's
 * chapter, right after it (the default), or at the end. One placed before or
 * between others is a side trip (aside): its visual starts from the main
 * chapters before it, the chapters after carry on without it, and finishing it
 * returns the learner to the step they were on. "instead" takes the place of
 * the learner's chapter and every one after it: what they asked for changes
 * what's ahead, so nothing they no longer want is left in the way. Returns its
 * id and its steps'.
 */
export function addChapter(ws: Workspace, title: string, titles: readonly string[], position: ChapterPosition = "after", practice = false): { workspace: Workspace; chapter: string; ids: string[] } {
  assertNotFigures(ws, "add_chapter");
  if (position === "instead") return replaceFrom(ws, title, titles, practice);
  const chapters = chaptersOf(ws);
  const chapter = nextId("c", chapters.map((c) => c.id));
  // Lessons from before chapters get theirs written down now, so the old steps stay together.
  const first = chapters[0]!.id;
  const plan = ws.plan.map((p) => (p.chapter ? p : { ...p, chapter: first }));
  const taken = plan.map((p) => p.id);
  const added: PlanEntry[] = [];
  for (const t of titles) added.push({ id: nextId("s", [...taken, ...added.map((a) => a.id)]), title: t, added: true, chapter });
  const here = chapters.findIndex((c) => c.id === chapterOf(ws, ws.at).id);
  const slot = position === "before" ? here : position === "after" ? here + 1 : chapters.length;
  const following = chapters[slot];
  const index = following ? plan.findIndex((p) => p.chapter === following.id) : -1;
  const at = index < 0 ? plan.length : index;
  const entry: Chapter = { id: chapter, title, ...(practice ? { practice } : {}), ...(at < plan.length ? { aside: true, from: ws.at } : {}) };
  const workspace = touch({ ...ws, plan: [...plan.slice(0, at), ...added, ...plan.slice(at)], chapters: [...chapters.slice(0, slot), entry, ...chapters.slice(slot)] });
  return { workspace, chapter, ids: added.map((a) => a.id) };
}

/** A chapter in place of the learner's and all after it. In place of every one, it's a new lesson under the same id. */
function replaceFrom(ws: Workspace, title: string, titles: readonly string[], practice: boolean): { workspace: Workspace; chapter: string; ids: string[] } {
  const chapters = chaptersOf(ws);
  const kept = chapters.slice(0, chapters.findIndex((c) => c.id === chapterOf(ws, ws.at).id));
  const plan = ws.plan.filter((p) => kept.some((c) => c.id === p.chapter));
  // Ids are never used twice: what the learner did is on record under the old ones.
  const taken = ws.plan.map((p) => p.id);
  const chapter = nextId("c", chapters.map((c) => c.id));
  const added: PlanEntry[] = [];
  for (const t of titles) added.push({ id: nextId("s", [...taken, ...added.map((a) => a.id)]), title: t, chapter });
  const keep = <T>(all: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([id]) => plan.some((p) => p.id === id)));
  const workspace = touch({
    ...ws,
    ...(kept.length ? {} : { title }),
    plan: [...plan, ...added],
    chapters: [...kept, { id: chapter, title, ...(practice ? { practice } : {}) }],
    steps: keep(ws.steps),
    tasks: keep(ws.tasks),
    ...(ws.viewed ? { viewed: keep(ws.viewed) } : {}),
    at: added[0]!.id,
  });
  return { workspace, chapter, ids: added.map((a) => a.id) };
}

export interface WriteResult {
  workspace: Workspace;
  step: LessonStep;
  /** True when it replaced a step that was already written. */
  updated: boolean;
  keepInteraction: boolean;
  /** Not wrong, but worth fixing for a better lesson. */
  warnings: string[];
}

/**
 * Writes a planned step, or rewrites one. The step must work on the stage as
 * the steps before it leave it, and every written step after it must still work.
 */
export function writeStep(ws: Workspace, id: string, draft: StepDraft, registry: Registry, authoring = false): WriteResult {
  const entry = planEntry(ws, id);
  const parsed = StepInput.safeParse(draft);
  if (!parsed.success) throw invalid("This step isn't written in the expected shape", issuesOf(parsed.error, "step"));
  const previous = ws.steps[id];
  if (authoring && !previous && !isFigures(ws)) {
    const pending = chapterPlan(ws, chapterOf(ws, id).id).find(p => !ws.steps[p.id]);
    if (pending && pending.id !== id)
      throw invalid(`Write ${pending.id} ("${pending.title}") before ${id}. Wait for each write to succeed so the next step builds on the right scene.`);
  }
  const input = reviseDraft(parsed.data, previous);
  const step: LessonStep = {
    id,
    title: input.title ?? entry.title,
    text: input.text,
    ...(input.simplified ? { simplified: input.simplified } : {}),
    ...(input.task ? { task: input.task } : {}),
    notes: input.notes ?? [],
    // Held wins: a value listed in both is shown, not moved.
    controls: (input.controls ?? []).filter((n) => !input.locked?.includes(n)),
    ...(input.locked?.length ? { locked: input.locked } : {}),
    readouts: input.readouts ?? [],
    changes: input.changes ?? [],
    ...(input.beats?.length ? { beats: input.beats } : {}),
    revision: previous ? previous.revision + 1 : 0,
  };
  const index = ws.plan.indexOf(entry);
  const before = stageBefore(ws, id, registry);
  const prior = ws.plan[index - 1];
  const earlier = prior && prior.chapter === entry.chapter ? ws.steps[prior.id] : undefined;
  const figures = isFigures(ws);
  const { stage, results } = prepareInteraction(input, step, earlier, before, registry, figures);
  // "${price}" where price already reads "$30" would show two signs.
  const formats = modelOf(stage);
  const oneSign = (text: string) => text.replace(/\$(?=\{([^{}]+)\})/g, (sign, name: string) => (formats.has(name.trim()) && formats.formatOf(name.trim())?.startsWith("$") ? "" : sign));
  step.text = oneSign(step.text);
  step.notes = step.notes.map((n) => ({ ...n, text: oneSign(n.text) }));
  const authorWarnings = results.flatMap(r => (r.added ?? r.updated ?? []).flatMap(item => item.warnings ?? []));
  const check = checkStep(step, stage, before, registry, { figures, prior: earlier });
  const figure = figures ? checkFigure(step) : { issues: [], warnings: [] };
  const beats = checkBeats(step.beats, stage, registry);
  const issues = [...figure.issues, ...check.issues, ...beats.issues];
  const pace = issues.length ? [] : paceWarnings(step, stage, modelOf(stage));
  const warnings = [...authorWarnings, ...figure.warnings, ...check.warnings, ...beats.warnings, ...pace];
  if (issues.length) throw invalid(figures ? "This figure can't be shown as written" : "This step can't be shown as written", issues);

  if (authoring && !figures) {
    const chapter = chapterOf(ws, id);
    const group = chapterPlan(ws, chapter.id);
    const others = group.filter(p => p.id !== id);
    const at = group.indexOf(entry);
    const asks = (s?: LessonStep) => s?.task?.type === "choice" || s?.task?.type === "predict";
    if (!chapter.practice && at >= 2 && asks(step) && asks(earlier) && asks(ws.steps[group[at - 2]!.id])) {
      warnings.push("Three answer prompts in a row. Check that each adds a new decision. If one repeats the explanation, let the learner explore that step freely.");
    }
    if (chapter.practice && !step.task && !others.some(p => ws.steps[p.id]?.task)) {
      const message = "Practice needs a learner attempt. Give a fresh scenario with task:{type:'choice',prompt,options:[{label,correct:true,feedback},{label,feedback}]}, or a prediction, estimate or goal. Explain why each outcome follows.";
      if (others.every(p => ws.steps[p.id])) throw invalid(message);
      if (others.filter(p => !ws.steps[p.id]).length === 1) warnings.push(message);
    }
    if (earlier && passive(step) && !live(stage) && samePicture(before, stage)) {
      const advice = "Only the caption or emphasis changed. Show a different outcome, replace the inherited picture with remove and add, or ask the learner to apply the idea to a new case with feedback.";
      if (passive(earlier) && samePicture(stageBefore(ws, earlier.id, registry), before))
        throw invalid(`Steps ${earlier.id} and ${id} repeat the same visual without a learner action. Rewrite ${id}.`, [advice]);
      warnings.push(advice);
    }
  }

  const plan = ws.plan.map((p) => (p.id === id ? { ...p, title: step.title } : p));
  const tasks = { ...ws.tasks };
  const keepInteraction = parsed.data.revise === true &&
    Object.keys(parsed.data).every(key => ["revise","title","text","notes","readouts"].includes(key));
  const progress = ws.tasks[id];
  if (keepInteraction && progress && progress.revision === previous?.revision)
    tasks[id] = { ...progress, revision: step.revision };
  else delete tasks[id];
  const next = touch({ ...ws, plan, steps: { ...ws.steps, [id]: step }, tasks });
  assertLaterSteps(next, index, registry);
  return { workspace: next, step, updated: previous !== undefined, keepInteraction, warnings };
}

/** Replays the whole lesson so a rewrite can't silently break a step after it. */
function assertLaterSteps(ws: Workspace, from: number, registry: Registry): void {
  // Each step's stage after its changes, so every step replays from the one its visual follows.
  const after = new Map<string, Stage>();
  ws.plan.forEach((entry, i) => {
    const step = ws.steps[entry.id];
    if (!step) return;
    const prev = stepsThrough(ws, entry.id).slice(0, -1).findLast((id) => after.has(id));
    try {
      after.set(entry.id, applyChanges(prev ? after.get(prev)! : emptyStage(), step.changes, registry).stage);
    } catch (e) {
      if (i <= from || !(e instanceof Failure)) throw e;
      throw invalid(`Step ${i + 1} ("${step.title}") would stop working: ${e.message}`, e.issues);
    }
  });
}

/** Moves the learner to a written step. */
export function goTo(ws: Workspace, id: string): Workspace {
  planEntry(ws, id);
  if (!ws.steps[id]) throw invalid(`Step "${id}" isn't written yet.`);
  return ws.at === id ? ws : touch({ ...ws, at: id });
}

/** The written step after `id`, if the next planned one is written. */
export function nextStep(ws: Workspace, id: string): { id: string; ready: boolean } | undefined {
  const entry = ws.plan[ws.plan.findIndex((p) => p.id === id) + 1];
  return entry && { id: entry.id, ready: entry.id in ws.steps };
}

/** A live scene has its own buttons and things to press, so a step on it is never just a caption. */
const live = (stage: Stage) => stage.items.some((i) => i.kind === "scene.live");

function passive(step: LessonStep) {
  return !step.task && !step.controls.length && !step.beats?.length;
}

// Compare resolved content, so a set that moves a live object counts as a change.
function samePicture(a: Stage, b: Stage) {
  const picture = (stage: Stage) => stage.items.map(({ kind, state }) => {
    const { focus, note, ...content } = state;
    return [kind, content];
  });
  return a.items.length > 0 && JSON.stringify(picture(a)) === JSON.stringify(picture(b));
}
