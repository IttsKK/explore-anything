import type { Change, Item, Overlay, Scope, Stage, Workspace } from "@explore/protocol";
import { addBinding, removeBinding } from "./bindings.ts";
import { Failure, invalid } from "./failure.ts";
import { addItems, removeItems, updateItems, type ItemResult, type Live } from "./items.ts";
import { resolveLive } from "./live.ts";
import type { Registry } from "./registry.ts";
import { ScopeModel } from "./scope.ts";

export const emptyStage = (): Stage => ({ items: [], bindings: [], values: {}, formulas: {} });

/** The stage's values and formulas, compiled. */
export const modelOf = (stage: Stage): ScopeModel => new ScopeModel(stage.values, stage.formulas);

/** Every value at its current setting, with formulas worked out. */
export const scopeOf = (stage: Stage, model = modelOf(stage)): Scope => model.evaluate();

export interface ChangeResult {
  added?: ItemResult[];
  updated?: ItemResult[];
  removed?: string[];
  binding?: string;
}

/**
 * Applies changes in order, all or nothing. Values and formulas must be
 * defined before a component's formulas use them.
 */
export function applyChanges(stage: Stage, changes: readonly (Change | Overlay)[], registry: Registry): { stage: Stage; results: ChangeResult[] } {
  let next = stage;
  let model = modelOf(stage);
  const results: ChangeResult[] = [];
  changes.forEach((change, i) => {
    try {
      const live: Live = { model, scope: model.evaluate() };
      const leaving = new Set(changes.slice(i + 1).flatMap((c) => (c.do === "remove" ? c.ids : [])));
      // Some fill the picture (a live scene, a cube to solve), so a new one takes the old one's place unless this step still uses both.
      const fills = (kind: string) => registry.has(kind) && Boolean(registry.get(kind).spec.fills);
      if (change.do === "add" && change.items.some((item) => fills(item.kind))) {
        const later = JSON.stringify(changes.slice(i + 1));
        const again = (id: string) => change.items.some((n) => n.id === id);
        const old = next.items.filter((item) => fills(item.kind) && (again(item.id) ? item.kind !== "scene.live" : !later.includes(`"${item.id}"`))).map((item) => item.id);
        if (old.length) next = removeItems(next, old);
      }
      const out = applyChange(next, change, registry, live, leaving);
      next = out.stage;
      if (change.do === "define" || change.do === "set") {
        model = modelOf(next);
        next = resolveStrict(next, model, registry);
      }
      results.push(out.result);
    } catch (e) {
      if (e instanceof Failure) throw new Failure(e.code, `Change ${i + 1} (${change.do}): ${e.message.replace(/\.$/, "")}.`, e.issues);
      throw e;
    }
  });
  return { stage: next, results };
}

/** A "set" works out expressions over the values as they were before it. */
export function setValues(values: Record<string, number | string>, { model, scope }: Live): Record<string, number> {
  return Object.fromEntries(
    Object.entries(values).map(([name, v]) => {
      if (typeof v === "number") return [name, v];
      const problem = model.issue(v);
      if (problem) throw invalid(`${name}: ${problem}`);
      const n = model.expression(v)(scope);
      if (!Number.isFinite(n)) throw invalid(`${name}: "${v}" doesn't work out to a number here.`);
      return [name, n];
    }),
  );
}

const short = (n: number) => String(Math.round(n * 1000) / 1000);

function applyChange(stage: Stage, change: Change | Overlay, registry: Registry, live: Live, leaving: ReadonlySet<string>): { stage: Stage; result: ChangeResult } {
  switch (change.do) {
    case "define": {
      const values = { ...stage.values, ...change.values };
      // A whole percentage slider (0–100) already uses display units. Only
      // fractional sliders need conversion. Quoted percent signs stay literal.
      for (const [name, def] of Object.entries(change.values ?? {})) {
        if (!def.measured && def.min >= 0 && def.max <= 1 && /^\+?0(?:\.0+)?%$/.test(def.format ?? ""))
          values[name] = { ...def, format: "ratio:" + def.format };
      }
      return { stage: { ...stage, values, formulas: { ...stage.formulas, ...change.formulas } }, result: {} };
    }
    case "set": {
      const unknown = Object.keys(change.values).filter((n) => !(n in stage.values));
      if (unknown.length) throw invalid(`No value${unknown.length > 1 ? "s" : ""} ${unknown.map((n) => `"${n}"`).join(", ")} to set. Define values first; formulas can't be set.`);
      const values = { ...stage.values };
      for (const [name, v] of Object.entries(setValues(change.values, live))) {
        const def = values[name]!;
        if (def.measured) throw invalid(name + " is supplied by a component and cannot be set directly.");
        if (v < def.min || v > def.max) throw invalid(`${name} = ${short(v)} is outside its range ${def.min} to ${def.max}.`);
        values[name] = { ...def, value: v };
      }
      return { stage: { ...stage, values }, result: {} };
    }
    case "add": {
      const { stage: s, added } = addItems(stage, change.items, registry, live, leaving);
      return { stage: s, result: { added } };
    }
    case "update": {
      const { stage: s, updated } = updateItems(stage, change.patches, registry, live);
      return { stage: s, result: { updated } };
    }
    case "remove":
      return { stage: removeItems(stage, change.ids), result: { removed: change.ids } };
    case "bind": {
      const { stage: s, binding } = addBinding(stage, change.binding, registry);
      return { stage: s, result: { binding: binding.id } };
    }
    case "unbind":
      return { stage: removeBinding(stage, change.id), result: {} };
  }
}

/** Works every live field out again; throws if a component can't take the new numbers. */
function resolveStrict(stage: Stage, model: ScopeModel, registry: Registry): Stage {
  const scope = model.evaluate();
  const items = stage.items.map((item) => {
    const state = resolveLive(item, scope, model);
    if (state === item.state) return item;
    const parsed = registry.get(item.kind).spec.state.safeParse(state);
    if (!parsed.success) throw invalid(`With the values as they are now, ${item.id} can't be drawn`, parsed.error.issues.map((i) => `${item.id}.state.${i.path.join(".")}: ${i.message}`));
    return { ...item, state: parsed.data as Record<string, unknown> };
  });
  return { ...stage, items };
}

/**
 * Works live fields out for `scope`, skipping any a component would reject
 * (a formula pushed past what it accepts). Returns the same items when nothing changed.
 */
export function resolveItems(items: Item[], scope: Scope, model: ScopeModel, registry: Registry): Item[] {
  let changed = false;
  const next = items.map((item) => {
    if (!item.live) return item;
    const state = resolveLive(item, scope, model);
    if (state === item.state) return item;
    const parsed = registry.get(item.kind).spec.state.safeParse(state);
    if (!parsed.success) return item;
    changed = true;
    return { ...item, state: parsed.data as Record<string, unknown> };
  });
  return changed ? next : items;
}

/** The plan entry at `index` opens a chapter whose visual starts empty (in a lesson an earlier Explore Anything combined from others). */
export function startsFresh(ws: Workspace, index: number): boolean {
  const own = ws.plan[index]?.chapter;
  if (index <= 0 || !own || ws.plan[index - 1]?.chapter === own) return false;
  return ws.chapters?.some((c) => c.id === own && c.fresh) ?? false;
}

/**
 * The step ids in plan order that build the visual up to and including `upTo`:
 * from the start, or from the fresh chapter it's in. A side-trip chapter
 * (aside) counts only for its own steps: the chapters after it carry on as if it weren't there.
 */
export function stepsThrough(ws: Workspace, upTo: string): string[] {
  const index = ws.plan.findIndex((p) => p.id === upTo);
  if (index < 0) return [];
  let start = index;
  while (start > 0 && !startsFresh(ws, start)) start--;
  const own = ws.plan[index]!.chapter;
  const asides = new Set((ws.chapters ?? []).filter((c) => c.aside && c.id !== own).map((c) => c.id));
  return ws.plan
    .slice(start, index + 1)
    .filter((p) => !p.chapter || !asides.has(p.chapter))
    .map((p) => p.id);
}

/** The stage a step's own changes apply to: what the steps before it leave. */
export function stageBefore(ws: Workspace, id: string, registry: Registry): Stage {
  return replay(ws, stepsThrough(ws, id).slice(0, -1), registry);
}

/**
 * The stage as it is when step `upTo` starts: every written step's changes up
 * to it, replayed in plan order. Steps still being written change nothing.
 */
export function buildStage(ws: Workspace, upTo: string, registry: Registry): Stage {
  return replay(ws, stepsThrough(ws, upTo), registry);
}

function replay(ws: Workspace, ids: readonly string[], registry: Registry): Stage {
  let stage = emptyStage();
  for (const id of ids) {
    const step = ws.steps[id];
    if (step) stage = applyChanges(stage, step.changes, registry).stage;
  }
  return stage;
}
