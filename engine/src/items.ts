import type { AddItem, Item, Patch, RegionRequest, Scope, Stage } from "@explore/protocol";
import { invalid, notFound } from "./failure.ts";
import { nextId } from "./ids.ts";
import { place } from "./layout.ts";
import { extractLive, liveIssues, mergeLive } from "./live.ts";
import type { Registry } from "./registry.ts";
import type { ScopeModel } from "./scope.ts";
import { ignoredFields, parseDisplay, parseState } from "./validate.ts";

export interface ItemResult {
  id: string;
  kind: string;
  region: Item["region"];
  notes: string[];
  warnings?: string[];
}

/** The lesson's values as they stand, for working out live fields while changes are applied. */
export interface Live {
  model: ScopeModel;
  scope: Scope;
}

/** Validates authored state: its formulas against the lesson's names, then the component's own schema. */
function readLive(raw: Record<string, unknown>, live: Live, where: string) {
  const issues = liveIssues(raw, live.model, `${where}.state`);
  if (issues.length) throw invalid(`Formulas in ${where} don't work as written`, issues);
  const { state, live: paths } = extractLive(raw, live.scope, live.model);
  return { state, paths };
}

/** `leaving`: items a later change of the same step removes, so their room is already free. */
export function addItems(stage: Stage, inputs: AddItem[], registry: Registry, live: Live, leaving?: ReadonlySet<string>): { stage: Stage; added: ItemResult[] } {
  let items = [...stage.items];
  const added: ItemResult[] = [];
  inputs.forEach((input, i) => {
    const where = `items[${i}]`;
    const { spec } = registry.get(input.kind);
    if (input.id && items.some((it) => it.id === input.id)) throw invalid(`Id "${input.id}" is already on the stage; use update instead.`);
    const id = input.id ?? nextId(spec.type, items.map((it) => it.id));
    const { state: resolved, paths } = readLive(input.state, live, where);
    const state = parseState(registry, input.kind, resolved, where);
    const display = parseDisplay(registry, input.kind, input.display, where);
    const { region, notes } = place(input.region, spec.size, leaving?.size ? items.filter((it) => !leaving.has(it.id)) : items);
    items = [...items, { id, kind: input.kind, region, state, display, ...(Object.keys(paths).length ? { live: paths } : {}) }];
    const warnings = [...ignoredFields(resolved, state, id + ".state"), ...ignoredFields(input.display, display, id + ".display")];
    added.push({ id, kind: input.kind, region, notes, ...(warnings.length ? { warnings } : {}) });
  });
  return { stage: { ...stage, items }, added };
}

export function applyPatch(stage: Stage, patch: Patch & { region?: RegionRequest }, registry: Registry, live: Live): { stage: Stage; result: ItemResult } {
  const index = stage.items.findIndex((i) => i.id === patch.id);
  const current = stage.items[index];
  if (!current) throw notFound(`No component "${patch.id}" on the stage.`);
  let next: Item = current;
  const warnings: string[] = [];
  if (patch.state) {
    const { state: resolved, paths } = readLive(patch.state, live, patch.id);
    const state = parseState(registry, current.kind, { ...current.state, ...resolved }, patch.id);
    warnings.push(...ignoredFields(resolved, state, patch.id + ".state"));
    const merged = mergeLive(current.live, Object.keys(patch.state), paths);
    next = { ...next, state, live: merged };
    if (!merged) delete next.live;
  }
  if (patch.display) next = { ...next, display: parseDisplay(registry, current.kind, { ...current.display, ...patch.display }, patch.id) };
  if (patch.display) warnings.push(...ignoredFields(patch.display, next.display, patch.id + ".display"));
  let notes: string[] = [];
  if (patch.region) {
    const others = stage.items.filter((i) => i.id !== patch.id);
    let region;
    ({ region, notes } = place({ ...current.region, ...patch.region }, current.region, others));
    next = { ...next, region };
  }
  return { stage: { ...stage, items: stage.items.with(index, next) }, result: { id: current.id, kind: current.kind, region: next.region, notes, ...(warnings.length ? { warnings } : {}) } };
}

export function updateItems(stage: Stage, patches: (Patch & { region?: RegionRequest })[], registry: Registry, live: Live): { stage: Stage; updated: ItemResult[] } {
  let next = stage;
  const updated: ItemResult[] = [];
  for (const patch of patches) {
    const { stage: s, result } = applyPatch(next, patch, registry, live);
    next = s;
    updated.push(result);
  }
  return { stage: next, updated };
}

export function removeItems(stage: Stage, ids: string[]): Stage {
  const missing = ids.filter((id) => !stage.items.some((i) => i.id === id));
  if (missing.length) throw notFound(`No component(s) ${missing.map((m) => `"${m}"`).join(", ")} on the stage.`);
  const items = stage.items.filter((i) => !ids.includes(i.id));
  // Bindings that depend on removed components can no longer work.
  const bindings = stage.bindings.filter((b) => !ids.includes(b.from.component) && !("component" in b.to && ids.includes(b.to.component)));
  return { ...stage, items, bindings };
}
