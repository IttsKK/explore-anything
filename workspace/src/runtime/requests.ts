import { addChapter, addSteps, buildStage, chapterOf, chaptersOf, createWorkspace, digest, type Digest, formatNumber, fromDocument, goalMet, invalid, modelOf, notFound, stageBefore, writeStep } from "@explore/engine";
import { targetsValue } from "@explore/protocol";
import type { Item, LessonStep, Overlay, Request, RequestOf, Scalar, Stage } from "@explore/protocol";
import { enter } from "./navigation.ts";
import { showOverlays } from "./tasks.ts";
import type { WorkspaceRuntime } from "./runtime.svelte.ts";

export async function handleRequest(rt: WorkspaceRuntime, req: Request): Promise<unknown> {
  switch (req.op) {
    case "ping":
      return { pong: true };
    case "open_workspace":
      return open(rt, req);
    case "add_steps":
      return add(rt, req);
    case "add_chapter":
      return chapter(rt, req);
    case "write_step":
      return write(rt, req);
    case "go_to_step":
      return goToStep(rt, req);
    case "act":
      return act(rt, req);
    case "read_activity":
      return read(rt, req);
    case "list_lessons":
      throw invalid("list_lessons is answered by the app, not a lesson window.");
  }
}

const planOf = (rt: WorkspaceRuntime) => {
  const chapters = chaptersOf(rt.workspace);
  return rt.workspace.plan.map((p) => ({ id: p.id, title: p.title, ...(chapters.length > 1 ? { chapter: chapterOf(rt.workspace, p.id).title } : {}), written: p.id in rt.workspace.steps }));
};

async function open(rt: WorkspaceRuntime, req: RequestOf<"open_workspace">) {
  if (req.workspace) {
    const doc = await rt.host.load?.(req.workspace);
    if (!doc) throw notFound(`No saved workspace "${req.workspace}".`);
    rt.load(fromDocument(doc));
  } else {
    rt.load(createWorkspace(req.title!, req.chapters ?? req.plan!, { practice: !!req.practice, figures: req.figures === true, ...(req.topic ? { topic: req.topic } : {}) }));
    rt.commit(rt.workspace);
  }
  return { workspace: rt.workspace.id, title: rt.workspace.title, ...(rt.workspace.figures ? { figures: true } : {}), plan: planOf(rt) };
}

function requireCurrent(rt: WorkspaceRuntime, id: string): void {
  if (rt.workspace.id !== id) throw notFound(`Workspace "${id}" isn't open here; the open one is "${rt.workspace.id}".`);
}

function add(rt: WorkspaceRuntime, req: RequestOf<"add_steps">) {
  requireCurrent(rt, req.workspace);
  const { workspace, ids } = addSteps(rt.workspace, req.titles, req.after);
  rt.commit(workspace);
  rt.lead = ids[0];
  return { added: ids, plan: planOf(rt) };
}

function chapter(rt: WorkspaceRuntime, req: RequestOf<"add_chapter">) {
  requireCurrent(rt, req.workspace);
  const { workspace, chapter, ids } = addChapter(rt.workspace, req.title, req.steps, req.position, req.practice);
  // The step on screen is gone with its chapter: it opens like a new lesson, on the first one written.
  if (req.position === "instead") rt.load(workspace);
  rt.commit(workspace);
  rt.lead = ids[0];
  // What its first step builds on: a chapter placed before or between others starts from the main chapters before it.
  const start = stageBefore(workspace, ids[0]!, rt.registry);
  const startsWith = { components: start.items.map((i) => `${i.id} (${i.kind})`), values: Object.keys(start.values), formulas: Object.keys(start.formulas) };
  return { chapter, added: ids, startsWith, plan: planOf(rt) };
}

/**
 * Takes the learner to a written step, to answer a question about it, and can
 * set its values so the visual shows what the answer is about. They glide there.
 */
function goToStep(rt: WorkspaceRuntime, req: RequestOf<"go_to_step">) {
  requireCurrent(rt, req.workspace);
  if (!(req.step in rt.workspace.steps)) {
    const written = rt.workspace.plan.filter((p) => p.id in rt.workspace.steps).map((p) => p.id);
    throw notFound(`Step "${req.step}" isn't written. Written steps: ${written.join(", ") || "none"}.`);
  }
  const set = req.set ?? {};
  const names = Object.keys(buildStage(rt.workspace, req.step, rt.registry).values);
  const unknown = Object.keys(set).filter((n) => !names.includes(n));
  if (unknown.length) throw notFound(`No value ${unknown.map((n) => `"${n}"`).join(", ")} in this step. Its values: ${names.join(", ") || "none"}.`);
  if (req.step !== rt.builtFor || rt.view !== "step") enter(rt, req.step, { quiet: true });
  if (Object.keys(set).length) showOverlays(rt, [{ do: "set", values: set }], { from: "now" });
  return { step: req.step, values: { ...rt.current, ...set } };
}

/**
 * Writes a step. The window follows: a rewrite of the step on screen (or one
 * before it) rebuilds it; the first step opens as soon as it's written, so the
 * learner starts with a live visual; the first follow-up step is gone to as soon as it's written.
 */
async function write(rt: WorkspaceRuntime, req: RequestOf<"write_step">) {
  requireCurrent(rt, req.workspace);
  let out = writeStep(rt.workspace, req.step, req.content, rt.registry, true);
  const tried = await tryOut(rt, out.workspace, req.step);
  if (tried) {
    requireCurrent(rt, req.workspace);
    // The learner may have moved on while it ran: write onto the lesson as it is now.
    out = writeStep(rt.workspace, req.step, req.content, rt.registry, true);
    // A slider shown to do nothing never reaches the learner, whether or not its author gets round to it.
    // (Unless its task is measured by it: the words of a question may name anything.)
    const { prompt: _p, feedback: _f, ...rule } = (out.workspace.steps[req.step]!.task ?? {}) as Record<string, unknown>;
    const goal = JSON.stringify(rule);
    const idle = tried.idle.filter((n) => !new RegExp(`\\b${n}\\b`).test(goal));
    if (idle.length) {
      out = writeStep(rt.workspace, req.step, { ...req.content, controls: out.workspace.steps[req.step]!.controls.filter((n) => !idle.includes(n)) }, rt.registry, true);
      out.warnings.push(`Left ${idle.map((n) => `"${n}"`).join(" and ")} out of this step's sliders: moving it changed nothing here. If it should, make the code use it and list it in controls again.`);
    }
    out.warnings.push(...tried.warnings);
  }
  rt.commit(out.workspace);
  const plan = rt.workspace.plan;
  const index = plan.findIndex((p) => p.id === req.step);
  const here = plan.findIndex((p) => p.id === rt.workspace.at);
  // The first of a batch of follow-up steps is gone to; the rest wait for Continue.
  const followUp = rt.lead === req.step && !out.updated;
  if (followUp) rt.lead = undefined;
  if (followUp || (index === 0 && !rt.started)) enter(rt, req.step);
  else if (!out.keepInteraction && rt.builtFor !== undefined && index <= here) enter(rt, rt.workspace.at, { quiet: true, preview: rt.view !== "step" });
  const unwritten = plan.filter((p) => !(p.id in rt.workspace.steps)).map((p) => p.id);
  return {
    step: req.step,
    ...(tried?.picture ? { picture: tried.picture } : {}),
    ...(tried?.claims.length ? { claims: tried.claims } : {}),
    ...(out.updated ? { updated: true } : {}),
    ...(tried?.fix.length ? { fix: tried.fix } : {}),
    ...(out.warnings.length ? { warnings: out.warnings } : {}),
    ...(tried?.said.length ? { said: tried.said, check: "These are the numbers and words the learner will see. Check each against what you know, and that each is true at that setting, before moving on. A line given with two settings is said at both and everywhere between: work out what the picture shows at each, and split the line where it stops being true. Where a sentence switches at a limit, compare the numbers as they're shown, rounded: at 85.2 against 85.4 it says \"not boiling until 85\" beside an 85." } : {}),
    stage: summarise(rt, req.step),
    unwritten,
    next: tried?.fix.length ? "Fix what's under fix with one live edit (live:{edits}, revise:true, same step), then continue." : nextAfterWrite(out.warnings.length > 0, unwritten.length === 0, rt.workspace.figures, out.updated),
  };
}

/** Runs what can only be judged by running it (a live scene), as this step leaves it. Refuses the step if it breaks. */
async function tryOut(rt: WorkspaceRuntime, ws: WorkspaceRuntime["workspace"], id: string): Promise<{ fix: string[]; warnings: string[]; said: string[]; claims: string[]; idle: string[]; picture?: string } | undefined> {
  const root = typeof document === "undefined" ? null : document.querySelector(".exa");
  const stage = buildStage(ws, id, rt.registry);
  const items = stage.items.filter((i) => rt.checks.has(i.kind));
  if (!root || !items.length) return undefined;
  const step = ws.steps[id]!;
  // A step that hands over a new slider has something of its own, even on the same picture.
  const last = ws.steps[ws.plan[ws.plan.findIndex((p) => p.id === id) - 1]?.id ?? ""];
  const earlier = last && step.controls.every((n) => last.controls.includes(n)) ? stageBefore(ws, id, rt.registry).items : [];
  const fix: string[] = [];
  const warnings: string[] = [];
  const said: string[] = [];
  const claims: string[] = [];
  const idle: string[] = [];
  let picture: string | undefined;
  for (const item of items) {
    // The scene names values its own way only when the lesson does too (write_step's live field): same name both sides.
    const moved = step.controls.filter((n) => item.live?.[`params.${n}`] === n);
    // Numbers it reports that this step puts in front of them.
    const near = JSON.stringify([step.readouts, step.text, step.task ?? ""]);
    const reads = stage.bindings.flatMap((b) => (b.from.component === item.id && targetsValue(b.to) && new RegExp(`\\b${b.to.value}\\b`).test(near) ? [b.from.property] : []));
    const report = await rt.checks.get(item.kind)!({ state: item.state, moved, at: root, text: step.text, reads, ...(earlier.some((i) => i.id === item.id) ? { before: earlier.find((i) => i.id === item.id)!.state } : {}), plays: playsOf(step.task, item), ...(step.task ? { question: { type: step.task.type, prompt: step.task.prompt, options: "options" in step.task ? step.task.options.length : 0 } } : {}), format: (n, v) => formatNumber(v, stage.values[n]?.format) });
    if (report.errors.length) throw invalid(`"${item.id}" breaks when it runs. Fix it with live:{id:"${item.id}", edits:[{old,new}]}`, report.errors);
    fix.push(...(report.fix ?? []));
    warnings.push(...report.warnings);
    said.push(...report.said);
    claims.push(...(report.claims ?? []));
    // Something else in the step may still use it.
    if (stage.items.length === 1) idle.push(...(report.idle ?? []));
    picture ??= report.picture;
    if (step.task?.type === "goal") {
      const reported = Object.fromEntries(stage.bindings.flatMap((b) => { const v = b.from.component === item.id ? report.start?.[b.from.property] : undefined; return typeof v === "number" && targetsValue(b.to) ? [[b.to.value, v]] : []; }));
      const model = modelOf(stage);
      if (Object.keys(reported).length && goalMet(step.task, model.evaluate(reported), model, () => undefined).met) fix.push("The goal is already met as the picture opens, so there is nothing for them to do. Start it somewhere else, or ask for something they have to bring about");
    }
    // 25 of what? A count is whole; a measurement with nothing after it leaves them guessing.
    const bare = step.readouts.flatMap((r) => {
      const from = stage.bindings.find((b) => b.from.component === item.id && targetsValue(b.to) && b.to.value === r.of)?.from.property, v = from ? report.start?.[from] : undefined;
      return typeof v === "number" && !Number.isInteger(v) && /^[−-]?[\d.,]+$/.test(formatNumber(v, stage.values[r.of]?.format)) ? [`"${stage.values[r.of]?.label ?? r.of}" shows a bare ${formatNumber(v, stage.values[r.of]?.format)}`] : [];
    });
    if (bare.length) warnings.push(`${bare[0]}: put its unit in the number's format (0%, 0.0 kg), or in the label if it has none`);
    const silent = !report.publishes ? [] : stage.bindings.filter((b) => b.from.component === item.id && !report.publishes!.includes(b.from.property)).map((b) => b.from.property);
    // Of the rest, only what this step uses: numbers left from an earlier one are nobody's concern.
    const mute = [...new Set(silent)].filter((p) => reads.includes(p));
    const shown = silent.filter((p) => stage.bindings.some((b) => b.from.component === item.id && b.from.property === p && targetsValue(b.to) && step.readouts.some((r) => targetsValue(b.to) && r.of === b.to.value)));
    if (shown.length) fix.push(`This step shows ${shown.join(", ")} above the picture, but its code never reports it, so it stands there empty or frozen. Leave it out with readouts (readouts:[] for none), or report it with exa.out`);
    else if (mute.length) warnings.push(`The scene never reported ${mute.join(", ")}: call exa.out({${mute[0]}: …}) when it starts, not only after a button, so the readout isn't empty.`);
  }
  // "Rounds usually land far below 14" sends them to a number that isn't there.
  const lost = Object.entries(stage.values).filter(([name, v]) => v.measured && v.label && !step.readouts.some((r) => r.of === name) && !step.text.includes(`{${name}}`) && new RegExp(`\\b${v.label.replace(/[^\w ]/g, ".")}\\b`, "i").test(step.text));
  if (lost.length) fix.push(`The text talks about "${lost[0]![1].label}", but its number isn't shown in this step. Add readouts:[{of:"${lost[0]![0]}"}], or write {${lost[0]![0]}} in the text`);
  const words = step.text.split(/\s+/).length;
  if (words > 60) fix.push(`The text is ${words} words: a wall beside a picture nobody then looks at. Say it as beats of exa.walk while it happens, and keep 40 words or fewer here`);
  return { fix, warnings, said, claims, idle, ...(picture ? { picture } : {}) };
}

/** The values each answer and the reveal set, by the component's own names for them. */
function playsOf(task: LessonStep["task"], item: Item): { when: string; values: Record<string, number> }[] {
  const mine = Object.entries(item.live ?? {}).flatMap(([path, expr]) => (path.startsWith("params.") ? [[expr, path.slice(7)] as const] : []));
  const read = (overlays: Overlay[] | undefined) =>
    Object.fromEntries((overlays ?? []).flatMap((o) => (o.do === "set" ? mine.flatMap(([value, name]) => (typeof o.values[value] === "number" ? [[name, o.values[value] as number]] : [])) : [])));
  const plays = task?.type === "choice" || task?.type === "predict" ? task.options.map((o) => ({ when: `after answering "${o.label}"`, values: read(o.shows) })) : [];
  if (task?.type === "predict" || task?.type === "estimate") plays.push({ when: "at the reveal", values: read(task.reveal) });
  return plays.filter((p) => Object.keys(p.values).length);
}

/** What the AI should do next, said where it will read it: in the reply to the step it just wrote. */
function nextAfterWrite(warned: boolean, complete: boolean, figures = false, updated = false): string | undefined {
  if (warned && !updated) return "Fix errors that affect the learner. Batch optional polish into one rewrite with revise:true, text and any other changed fields, then continue.";
  if (warned && updated) return "Continue unless the step is broken or misleading. Avoid further rewrites for minor wording or spacing.";
  if (figures) return complete ? "Every figure is written. Say what to try in one line." : undefined;
  if (complete) return "Every step is written. While the learner is on this topic, keep it in this lesson: read_activity at the start of each reply, and when they want more (to go further, practise, or something to remember it by) add_chapter here rather than making a separate page, document or artifact. If they want it different instead (on their own cube, their own numbers, another way), add_chapter with position \"instead\", so what they didn't want is gone.";
  return undefined;
}

/** What the visual holds after a step, so the next step can build on it by name. */
function summarise(rt: WorkspaceRuntime, step: string): { components: string[]; values: string[]; formulas: string[] } {
  // Replaying a lesson is cheap: a handful of validated changes.
  const stage: Stage = rt.builtFor === step ? rt.entry : buildStage(rt.workspace, step, rt.registry);
  return { components: stage.items.map((i) => `${i.id} (${i.kind})`), values: Object.keys(stage.values), formulas: Object.keys(stage.formulas) };
}

async function act(rt: WorkspaceRuntime, req: RequestOf<"act">) {
  requireCurrent(rt, req.workspace);
  if (!rt.stage.items.some((i) => i.id === req.component)) throw notFound(`No component "${req.component}" in this step.`);
  rt.aiActing = true;
  try {
    await rt.actions.run(req.component, req.action);
  } finally {
    rt.aiActing = false;
    rt.rebase([req.component]);
  }
  return { component: req.component, action: req.action, values: rt.values.of(req.component) };
}

function read(rt: WorkspaceRuntime, req: RequestOf<"read_activity">): Digest {
  requireCurrent(rt, req.workspace);
  const values: Record<string, Scalar> = { ...rt.current };
  for (const item of rt.stage.items) for (const [k, v] of Object.entries(rt.values.of(item.id))) values[`${item.id}.${k}`] = v;
  const out = digest(rt.workspace, values);
  rt.commit(out.workspace);
  return out.digest;
}
