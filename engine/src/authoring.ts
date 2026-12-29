import { targetsValue, type LessonStep, type Stage, type StepInput } from "@explore/protocol";
import { invalid } from "./failure.ts";
import type { Registry } from "./registry.ts";
import { valuesUnder } from "./scope.ts";
import { applyChanges, modelOf } from "./stage.ts";

// Keep authoring shortcuts out of persisted steps. Replays use ordinary changes.
export function reviseDraft(input: StepInput, previous?: LessonStep): StepInput {
  if (!input.revise) return input;
  if (!previous) throw invalid("Only a written step can be revised.");
  const { id, revision, ...content } = previous;
  return { ...content, ...input, ...(input.changes ? { changes: [...input.changes, ...settings(input.changes, content.changes)] } : {}) };
}

/**
 * An edit to a live scene's code says nothing about which stage the step sets, so the settings
 * the step already had stay. Without them it opens on the step before's picture.
 */
function settings(next: NonNullable<StepInput["changes"]>, before: LessonStep["changes"]): LessonStep["changes"] {
  const code = next.some((c) => (c.do === "update" && c.patches.some((p) => p.state !== undefined && "code" in p.state)) || (c.do === "add" && c.items.some((i) => i.kind === "scene.live")));
  return code && !next.some((c) => c.do === "set") ? before.filter((c) => c.do === "set") : [];
}

export function prepareInteraction(input: StepInput, step: LessonStep, prior: LessonStep | undefined,
  before: Stage, registry: Registry, figures: boolean) {
  const applied = applyChanges(before, step.changes, registry);
  // A round selects a discrete matching. Its linked counter must advance
  // in the same whole steps even if the author omitted slider precision.
  for (const item of applied.stage.items) {
    if (item.kind !== "diagram.scene") continue;
    for (const [path, name] of Object.entries(item.live ?? {})) {
      if (!/^links\.[^.]+\.round$/.test(path)) continue;
      const def = applied.stage.values[name];
      if (!def || def.step !== undefined || def.play || def.measured || !step.controls.includes(name)) continue;
      if (![def.min,def.max,def.value].every(Number.isInteger)) continue;
      const values = { [name]: { ...def, step: 1 } };
      if (step.changes.length >= 16) throw invalid("Give the round control step: 1.");
      const change = { do: "define" as const, values };
      step.changes = [...step.changes, change];
      applied.stage = applyChanges(applied.stage,[change],registry).stage;
    }
  }
  const { run } = input;
  if (run) {
    const clock = applied.stage.values[run];
    if (!clock?.play) throw invalid('run needs a value defined with play, such as t with play: {}.');
    if (step.locked?.includes(run) || (input.controls && !input.controls.includes(run)))
      throw invalid("Include the played value in controls or omit controls for this trial.");
    if (step.changes.length >= 16) throw invalid("Leave room for the trial reset in changes.");
    const reset = { do: "set" as const, values: { [run]: clock.min } };
    step.changes = [...step.changes, reset];
    applied.stage = applyChanges(applied.stage, [reset], registry).stage;
    if (!input.controls) step.controls = [run];
  }
  // A clock parked at the first frame leaves a simulation inert. Prefer
  // the built-in split handle over duplicating it in a full control strip.
  if (!figures && !run && !step.task && !step.controls.some(n => applied.stage.values[n]?.play)) {
    const stage = applied.stage;
    const live = stage.items.flatMap(item => Object.values(item.live ?? {}));
    const clocks = Object.entries(stage.values).filter(([name, def]) =>
      def.play && !step.locked?.includes(name) && live.includes(name) &&
      (/\b(?:press|hit|tap|click) play\b/i.test(step.text) ||
       (def.value === def.min && stage.items.some(i => i.kind === "flow.distribution" && i.live?.at === name))));
    if (clocks.length === 1) {
      const name = clocks[0]![0];
      const duplicate = step.controls.findIndex(n => stage.items.some(i =>
        i.kind === "flow.distribution" && Object.entries(i.live ?? {}).some(([key, expr]) =>
          /^recipients\.[^.]+\.share$/.test(key) && expr === n)));
      if (step.controls.length < 3) step.controls = [...step.controls, name];
      else if (duplicate >= 0) step.controls = step.controls.map((n,i) => i === duplicate ? name : n);
      else throw invalid("Leave a control slot for Play. Move one starting condition to a separate step.");
    }
  }
  const task = step.task;
  if (figures || !task) return applied;
  const stage = applied.stage;
  const model = modelOf(stage);
  const canMove = (name: string) => !!stage.values[name] && !stage.values[name]?.measured && !step.locked?.includes(name)
    && !stage.bindings.some(b => targetsValue(b.to) && b.to.value === name);
  if (task.type === "estimate" && !input.controls && !run && canMove(task.guess))
    step.controls = [task.guess];
  if (task.type !== "goal") return applied;
  const target = task.reach?.of.trim();
  const expression = target ?? (typeof task.when === "string" ? task.when : undefined);
  if (!expression || model.issue(expression)) return applied;
  if (!input.controls && !run) {
    const candidates = [...valuesUnder(expression, model)].filter(canMove);
    const known = prior?.controls.filter(name => candidates.includes(name)) ?? [];
    // Don't guess which of several independent inputs the learner should use.
    if (known.length) step.controls = known;
    else if (candidates.length === 1 && !stage.items.some(item => Object.values(item.live ?? {}).includes(candidates[0]!)))
      step.controls = candidates;
  }
  // Keep the instruments used to judge a threshold, including companion
  // readings from the same live component. An explicit [] still opts out.
  if (!input.readouts && !target && prior) {
    const inputs = valuesUnder(expression, model);
    const sources = new Map<string, string>();
    for (const { from, to } of stage.bindings) {
      if (targetsValue(to)) sources.set(to.value, from.component);
    }
    const relevant = new Set([...inputs].map(name => sources.get(name)).filter(Boolean));
    step.readouts = prior.readouts.filter(({ of }) =>
      !step.controls.includes(of) && (inputs.has(of) || relevant.has(sources.get(of)))
    ).map(meter => ({ ...meter }));
  }
  if (!input.readouts && target && !step.controls.includes(target) && !step.text.includes("{" + target + "}")) {
    const meter = prior?.readouts.find(r => r.of === target);
    const def = stage.formulas[target] ?? stage.values[target];
    if (meter) step.readouts = [{ ...meter }];
    else if (typeof def === "object" && def.label?.trim() && def.label.length <= 24)
      step.readouts = [{ of: target, label: def.label }];
  }
  return applied;
}
