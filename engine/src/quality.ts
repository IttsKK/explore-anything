import { LONGEST_PLAY_MS, targetsValue, type EstimateTask, type GoalTask, type LessonStep, type Option, type Overlay, type Scope, type Stage } from "@explore/protocol";
import { Failure } from "./failure.ts";
import { sampleScopes } from "./samples.ts";
import type { Registry } from "./registry.ts";
import { valuesUnder, type ScopeModel } from "./scope.ts";
import { applyChanges, modelOf, setValues } from "./stage.ts";
import { vagueReferences } from "./references.ts";
import { coarseAmounts } from "./sliders.ts";
import { givenTarget } from "./targets.ts";
import { linesOver, noteLinesOver } from "./length.ts";
import { drawingProblems } from "./visuals.ts";
import { doubledUnits, liveIn, parseText } from "./text.ts";
import { validateCondition } from "./validate.ts";

const MAX_PARAGRAPHS = 3;
/** Lines over the window at which a step is refused rather than warned about. */
const REFUSE_OVER = 4;
/** Words that ask for one exact best spot, which a threshold can't check. */
const EXTREME = /\b(highest|lowest|peak|maximum|minimum|(?<!at )most|(?<!at )least|biggest|smallest|largest|best)\b/i;

export interface StepCheck {
  /** Must be fixed: the step can't work as written. */
  issues: string[];
  /** Worth fixing: the step works, but teaches less well. */
  warnings: string[];
}

/**
 * Checks a step against the stage it starts on, so every lesson clears the
 * same bar: what it quotes exists, its goal can be reached (and isn't already
 * met), its question has one right answer, and the visual moves with it.
 */
export function checkStep(step: LessonStep, stage: Stage, before: Stage, registry: Registry, { figures = false, prior }: { figures?: boolean; prior?: LessonStep | undefined } = {}): StepCheck {
  const model = modelOf(stage);
  const issues: string[] = [];
  const warnings: string[] = [];

  if (!figures && parseText(step.text).length > MAX_PARAGRAPHS) issues.push(`text: keep it to one or two short paragraphs (it has ${parseText(step.text).length}).`);
  const scope = model.evaluate();
  for (const [where, text] of wordsOf(step)) {
    issues.push(...quoteIssues(text, model, where));
    warnings.push(...doubledUnits(text, scope, model, where));
  }
  step.controls.forEach((name, i) => {
    if (stage.values[name]?.measured) issues.push("A measurement is read-only. Give a control for its input instead of " + name + ".");
    if (!(name in stage.values)) issues.push(`controls[${i}]: "${name}" isn't a lesson value${name in stage.formulas ? " (it's a formula; give a control for a value it uses)" : ""}.`);
  });
  (step.locked ?? []).forEach((name, i) => {
    if (!(name in stage.values)) issues.push(`locked[${i}]: "${name}" isn't a lesson value.`);
    else if (step.controls.includes(name)) issues.push(`locked[${i}]: "${name}" is in controls too; a value is either moved or held.`);
  });
  step.readouts.forEach((r, i) => {
    const problem = model.issue(r.of);
    if (problem) issues.push(`readouts[${i}].of: ${problem}`);
  });
  step.notes.forEach((n, i) => {
    if (n.when) issues.push(...validateCondition(n.when, stage, model, registry).map((m) => `notes[${i}].when: ${m}`));
  });

  for (const item of stage.items) {
    if (item.kind === "diagram.scene" && Array.isArray(item.state.links)) {
      for (const link of item.state.links) {
        if (link.pattern !== "rounds") continue;
        const count = item.live?.[`groups.${link.in}.count`];
        const cursor = item.live?.[`links.${link.id}.round`];
        const clamp = cursor?.match(/^min\(\s*(\w+)\s*,/);
        const round = clamp?.[1] ?? cursor;
        if (!count || !round || !step.controls.includes(round) || !stage.values[round]) continue;
        const inputs = [...valuesUnder(count, model)].filter(n => step.controls.includes(n) && n !== round);
        if (inputs.length !== 1) continue;
        for (const sample of sampleScopes(model, inputs)) {
          const n = Math.round(model.expression(count)(sample));
          const rounds = n % 2 ? n : n - 1;
          if (stage.values[round]!.max > rounds) {
            issues.push(`With ${n} participants only ${rounds} rounds exist, but ${round} goes to ${stage.values[round]!.max}. Fix the participant count with set for this step, expose only the round control, and use floor(n/2) games per round. Odd groups have one bye per round.`);
            break;
          }
        }
      }
    }
    if (item.kind === "flow.distribution" && item.live?.spend && Array.isArray(item.state.recipients)
        && item.state.recipients.every(r => r.spend !== undefined))
      issues.push("Every recipient overrides the shared spend control. Remove individual spend fields from recipients or bind each recipient directly.");
  }

  // A slider that only sets its own value cannot demonstrate a change.
  if (step.controls.length && stage.items.length && !stage.bindings.length && !step.notes.length && !issues.length) {
    const expressions = [...stage.items.flatMap(item => Object.values(item.live ?? {})), ...step.readouts.map(r => r.of), ...liveIn(step.text)];
    const used = new Set(expressions.flatMap(expr => [...valuesUnder(expr, model)]));
    for (const name of step.controls) {
      if (!used.has(name) && step.task?.type !== "goal" && step.task?.type !== "estimate")
        warnings.push('Control "' + name + '" has no link to the visual, text or readouts. Connect it to a live field or remove it.');
    }
  }
  const task = step.task;
  if (task?.type === "choice" || task?.type === "predict") {
    const right = task.options.filter((o) => o.correct).length;
    if (right !== 1) issues.push(`task: mark exactly one option correct (${right} are).`);
    task.options.forEach((o, i) => issues.push(...overlayIssues(o.shows, stage, registry, `task.options[${i}].shows`)));
    if (task.type === "predict") issues.push(...overlayIssues(task.reveal, stage, registry, "task.reveal"));
    // A live scene that draws the answer as it's tapped (exa.guess) already shows what each would mean.
    const follows = stage.items.some((i) => typeof i.state.code === "string" && i.state.code.includes("exa.guess("));
    if (!follows) warnings.push(...silentWrongAnswers(task.options));
    task.options.forEach((o, i) => warnings.push(...squeezed(o.shows, stage, model, `task.options[${i}].shows`)));
    if (task.type === "predict") warnings.push(...squeezed(task.reveal, stage, model, "task.reveal"));
    if (task.type === "predict" && !task.reveal?.length) warnings.push("task.reveal: a prediction should play out what really happens on the visual once it's locked in. Give it a reveal.");
  }
  if (task?.type === "goal") issues.push(...goalIssues(task, step, stage, model, registry));
  if (task?.type === "goal") warnings.push(...givenTarget(task, step));
  if (task?.type === "goal" && !task.feedback && !step.notes.length) warnings.push(`task.feedback: when they manage it they're only told "That's it." This is when they're listening: say what it shows and why it worked, in a sentence.`);
  if (task?.type === "goal" && task.when && !task.reach && EXTREME.test(task.prompt)) warnings.push(`task: "${task.prompt}" asks for the ${EXTREME.exec(task.prompt)![0].toLowerCase()}, but a when condition is met anywhere it holds, so the learner can stop short and be told they found it. Use reach with the exact value as to (the window snaps there), and say the number in the feedback.`);
  if (task?.type === "estimate") {
    issues.push(...estimateIssues(task, step, stage, model));
    issues.push(...overlayIssues(task.reveal, stage, registry, "task.reveal"));
    if (!issues.length && !drawn(task.guess, stage)) warnings.push(`task.guess: nothing on the visual shows ${task.guess}, so the learner's guess changes nothing they can see. Draw it (a guide or marker at {"=": "${task.guess}"}).`);
    if (!issues.length && Math.abs(model.evaluate()[task.guess]! - model.expression(task.answer)(model.evaluate())) <= task.within) {
      warnings.push(`task: ${task.guess} starts within ${task.within} of the answer, so doing nothing counts as right. Start it elsewhere (a 'set' change).`);
    }
  }

  if ((task?.type === "predict" || task?.type === "estimate") && step.controls.some((n) => task.type !== "estimate" || n !== task.guess)) {
    warnings.push(...movesBeforeAnswering(step.text));
  }
  const repeated = !figures && prior && task?.type !== "choice" && step.controls.length > 0 &&
    step.controls.length === prior.controls.length && step.controls.every(n => prior.controls.includes(n)) &&
    !step.beats?.length && !((task?.type === "predict" || task?.type === "estimate") && task.reveal?.length) &&
    JSON.stringify(before.items) === JSON.stringify(stage.items) &&
    JSON.stringify(before.bindings) === JSON.stringify(stage.bindings);
  if (repeated) warnings.push("This step doesn't change the visual or the controls (" + step.controls.join(", ") + "). Show what causes the result: isolate one part, reveal the process, or try a different constraint. Merge steps if the learner would just repeat the same action.");
  else if (!changesVisual(step, before, stage)) warnings.push(stage.items.some((i) => i.kind === "scene.live") ? "This step leaves the scene exactly as it was. Move it on: set a hidden stage value your code watches, so what this step is about appears or changes." : "This step doesn't change the visual. Most steps should show something new, so the picture moves with the words.");
  warnings.push(...staticNumbers(step, model));
  warnings.push(...coarseAmounts(step.changes), ...vagueReferences(step, stage), ...drawingProblems(stage, before, model));
  // A figure's caption runs under the visual, not in the steps panel (figures.ts checks it).
  const { opened: over, answered } = figures ? { opened: 0, answered: 0 } : linesOver(step);
  // A little over is worth a note; well over hides the task below the fold, so it's refused.
  if (over >= REFUSE_OVER) issues.push(`text: this step is about ${over} lines too long for the window, so the task sits below the fold and the learner has to scroll to find it. Cut the text to the one idea (a sentence or two) and let the visual carry the rest; shorten long options too.`);
  else if (over > 0) warnings.push(`This step is about ${over} line${over === 1 ? "" : "s"} too long for the window, so the learner has to scroll to reach the task. Cut the text to the one idea (a sentence or two); the visual carries the rest.`);
  else if (answered > 0) warnings.push(`Once answered, this step runs about ${answered} line${answered === 1 ? "" : "s"} past the window, so the feedback sits below the fold. The pick, the right answer and the longest feedback stay on screen: shorten the text or that feedback (one sentence each).`);
  // The estimate runs a little high for notes; under four lines they still show.
  if (!figures && over === 0 && noteLinesOver(step) >= 4) warnings.push("The note under this step is cut off at the bottom of the window: shorten the text or the note, or drop the note.");
  // Naming a control to use, "Press **Launch**", isn't a term to learn.
  const bold = step.text.replace(/\b(press|tap|click|slide|drag|move|use|switch on|set|change|try)(ing)? (the )?\*\*[^*]+\*\*(( and|,|, then|,? or) \*\*[^*]+\*\*)*/gi, "").match(/\*\*[^*]+\*\*/g)?.length ?? 0;
  if (bold > 2) warnings.push(`The text bolds ${bold} things. Bold only the new term this step introduces, so bold always means "a word to learn".`);
  if ((task?.type === "predict" || task?.type === "choice") && /\{[^}]+\}/.test(task.prompt) && task.options.some((o) => o.shows?.length)) {
    warnings.push("task.prompt quotes a live value, and an answer's picture moves the values, so the question would change under the learner. Write the number into the prompt.");
  }
  return { issues, warnings };
}

/** Every piece of text in the step that may quote live values. */
function wordsOf(step: LessonStep): [string, string][] {
  const out: [string, string][] = [["text", step.text]];
  step.notes.forEach((n, i) => out.push([`notes[${i}].text`, n.text]));
  const task = step.task;
  if (task) {
    out.push(["task.prompt", task.prompt]);
    if ((task.type === "goal" || task.type === "estimate") && task.feedback) out.push(["task.feedback", task.feedback]);
    if (task.type === "choice" || task.type === "predict") task.options.forEach((o, i) => o.feedback && out.push([`task.options[${i}].feedback`, o.feedback]));
  }
  return out;
}

function quoteIssues(text: string, model: ScopeModel, where: string): string[] {
  return liveIn(text).flatMap((expr) => {
    const problem = model.issue(expr);
    return problem ? [`${where}: {${expr}}: ${problem}`] : [];
  });
}

function overlayIssues(overlays: Overlay[] | undefined, stage: Stage, registry: Registry, where: string): string[] {
  if (!overlays?.length) return [];
  try {
    applyChanges(stage, overlays, registry);
    return [];
  } catch (e) {
    if (!(e instanceof Failure)) throw e;
    return [`${where}: ${e.message}`, ...(e.issues ?? [])];
  }
}

/**
 * A real-time value (played with no seconds of its own, like time in a motion)
 * that the lesson runs further than LONGEST_PLAY_MS is sped up to fit, so the
 * motion silently stops being real time. Paced values (a count) may squeeze.
 */
function squeezed(overlays: Overlay[] | undefined, stage: Stage, model: ScopeModel, where: string): string[] {
  const out: string[] = [];
  for (const o of overlays ?? []) {
    if (o.do !== "set") continue;
    let values: Record<string, number>;
    try {
      values = setValues(o.values, { model, scope: model.evaluate() });
    } catch {
      continue;
    }
    for (const [name, to] of Object.entries(values)) {
      const def = stage.values[name];
      if (!def?.play || def.play.seconds !== undefined) continue;
      const s = Math.abs(to - def.value);
      if (s * 1000 > LONGEST_PLAY_MS) out.push(`${where}: playing ${name} to ${to} takes ${s.toFixed(1)} s, past the ${LONGEST_PLAY_MS / 1000} s limit, so it's sped up and no longer runs in real time. Play it less far, or slow the world down so the motion fits.`);
    }
  }
  return out;
}

function silentWrongAnswers(options: Option[]): string[] {
  const silent = options.filter((o) => !o.correct && !o.shows?.length).length;
  return silent ? [`${silent} wrong answer${silent > 1 ? "s don't" : " doesn't"} change the visual. Showing what a wrong answer would mean ("shows") teaches more than "try again".`] : [];
}

/** Values the learner can move in this step: its controls, fields dragged as a bare value, and bindings into values. */
export function learnerValues(step: LessonStep, stage: Stage): string[] {
  const names = new Set(step.controls.filter((n) => n in stage.values));
  for (const item of stage.items) for (const expr of Object.values(item.live ?? {})) if (expr in stage.values) names.add(expr);
  for (const b of stage.bindings) if (targetsValue(b.to)) names.add(b.to.value);
  return [...names];
}

function goalIssues(task: GoalTask, step: LessonStep, stage: Stage, model: ScopeModel, registry: Registry): string[] {
  const issues: string[] = [];
  if (task.reach) {
    const problem = model.issue(task.reach.of);
    if (problem) issues.push(`task.reach.of: ${problem}`);
  }
  if (task.when) issues.push(...validateCondition(task.when, stage, model, registry).map((m) => `task.when: ${m}`));
  for (const [name, v] of Object.entries(task.snap ?? {})) {
    if (!(name in stage.values)) issues.push(`task.snap: "${name}" isn't a lesson value.`);
    else if (typeof v === "string" && model.issue(v)) issues.push(`task.snap.${name}: ${model.issue(v)}`);
  }
  if (issues.length || (task.when && typeof task.when !== "string")) return issues;

  const free = learnerValues(step, stage);
  if (!free.length) return ["task: nothing in this step lets the learner work toward the goal. Give a control (controls: [\"p\"]) or something to drag."];
  // Only the renderer can evaluate published outputs. Sampling their placeholder
  // zeros would reject reachable goals or mark them complete before publication.
  const expression = task.reach?.of ?? task.when;
  if (typeof expression === "string" && [...valuesUnder(expression, model)].some(name =>
    stage.values[name]?.measured && stage.bindings.some(b => targetsValue(b.to) && b.to.value === name)
  )) return issues;
  const met = goalTest(task, model);
  const entry = model.evaluate();
  if (met(entry)) issues.push("task: the goal is already met when the step starts. Start the values somewhere else (a 'set' change).");
  if (!sampleScopes(model, free).some(met) && !crosses(task, model, free)) {
    issues.push(`task: the goal can't be reached by moving ${free.join(", ")} within their ranges. Check the target, the ranges, or the controls.`);
  }
  return issues;
}

/** Does any component on the stage draw from `name` (a live field whose formula uses it)? */
function drawn(name: string, stage: Stage): boolean {
  const uses = new RegExp(`(^|[^\\w.])${name}([^\\w]|$)`);
  return stage.items.some((item) => Object.values(item.live ?? {}).some((f) => uses.test(f)));
}

function estimateIssues(task: EstimateTask, step: LessonStep, stage: Stage, model: ScopeModel): string[] {
  const def = stage.values[task.guess];
  if (!def) return [`task.guess: "${task.guess}" isn't a lesson value${task.guess in stage.formulas ? " (it's a formula; the guess must be a value the learner sets)" : ""}.`];
  const issues: string[] = [];
  if (!learnerValues(step, stage).includes(task.guess)) issues.push(`task.guess: the learner can't set ${task.guess} in this step. Add it to controls.`);
  const problem = model.issue(task.answer);
  if (problem) return [...issues, `task.answer: ${problem}`];
  const answer = model.expression(task.answer)(model.evaluate());
  if (!Number.isFinite(answer)) issues.push(`task.answer: "${task.answer}" doesn't work out to a number when the step starts.`);
  else if (answer < def.min || answer > def.max) issues.push(`task.answer: it's ${answer}, outside ${task.guess}'s range ${def.min} to ${def.max}, so no guess can reach it.`);
  return issues;
}

/** A goal over lesson values as a test on a scope. Component predicates aren't covered here. */
export function goalTest(task: GoalTask, model: ScopeModel): (scope: Scope) => boolean {
  if (task.reach) {
    const { to, within } = task.reach;
    const of = model.expression(task.reach.of);
    return (scope) => Math.abs(of(scope) - to) <= within;
  }
  return model.test(task.when as string);
}

/** A reach goal also counts as reachable when the target lies between two settings (a fast drag passes over it). */
function crosses(task: GoalTask, model: ScopeModel, free: string[]): boolean {
  if (!task.reach) return false;
  const of = model.expression(task.reach.of);
  const signs = new Set(sampleScopes(model, free).map((s) => Math.sign(of(s) - task.reach!.to)).filter((s) => s !== 0 && Number.isFinite(s)));
  return signs.size > 1;
}

function changesVisual(step: LessonStep, before: Stage, stage: Stage): boolean {
  if (step.changes.some((c) => c.do !== "define") || step.beats?.length) return true;
  if ((step.task?.type === "predict" || step.task?.type === "estimate") && step.task.reveal?.length) return true;
  return JSON.stringify(before.items) !== JSON.stringify(stage.items);
}

const MATH_NEIGHBOUR = /[/^*×÷=+²³√πθ]/;

/**
 * A number in the text that matches a formula's current value is probably
 * describing the visual; written as {name}, it stays right when things move.
 */
function staticNumbers(step: LessonStep, model: ScopeModel): string[] {
  if (!step.controls.length) return [];
  const scope = model.evaluate();
  const plain = step.text.replace(/\{[^{}]*\}/g, "");
  const linked = step.controls.filter(name => !step.locked?.includes(name) && !step.text.includes("{"+name+"}"));
  const out: string[] = [];
  for (const m of plain.matchAll(/\d+(?:\.\d+)?/g)) {
    const n = Number(m[0]);
    // Catch a fixed setting paired with a live result in the same sentence.
    // A standalone starting instruction or comparison can legitimately be fixed.
    const control = linked.find(name => scope[name] === n);
    if (control && /\{[^{}]+\}/.test(step.text) && step.text.split(/[.!?]\s+/).some(sentence =>
      /\{[^{}]+\}/.test(sentence) && sentence.match(/\d+(?:\.\d+)?/g)?.includes(m[0]) && /\bat\b/i.test(sentence)
    )) {
      out.push(`Check the fixed setting ${m[0]} next to a live result. If they should move together, use {${control}} and keep the unit in its format.`);
      continue;
    }
    // Small whole numbers ("from 0 to 4") and numbers inside written math ("x²/4 + 1") are rarely about the visual.
    if (Number.isInteger(n) && n <= 10) continue;
    if (MATH_NEIGHBOUR.test(plain[m.index - 1] ?? "") || MATH_NEIGHBOUR.test(plain[m.index + m[0].length] ?? "")) continue;
    const name = Object.keys(model.formulas).find((f) => Math.abs(scope[f]! - n) < 1e-6);
    if (name) out.push(`text: "${m[0]}" is the current value of ${name}. Write {${name}} so it stays right when the learner moves things.`);
  }
  return out;
}

const MOVE = /\b(drag|slide|move|use the slider|press play|hit play|tap play)\b/gi;
const AFTER = /\b(then|after|once|when)\b/i;

/**
 * A prediction or estimate holds the controls until the learner answers, so
 * text that sends them to the controls first ("drag the price") points at
 * something they can't use yet. "Predict, then drag to check" reads fine.
 */
function movesBeforeAnswering(text: string): string[] {
  for (const m of text.matchAll(MOVE)) {
    const lead = text.slice(Math.max(0, m.index - 40), m.index);
    if (!AFTER.test(lead)) {
      return [`text: "${m[0]}" asks for the controls, but they wait until the learner answers this step's task. Ask first, and say to ${m[0].toLowerCase()} after ("Predict, then ${m[0].toLowerCase()} to check"), or move the hands-on part to its own step.`];
    }
  }
  return [];
}
