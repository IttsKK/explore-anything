import { matchInput, matchProperty, targetsValue, type Binding, type BindingInput, type Scalar, type Stage } from "@explore/protocol";
import { compile, exprIssue } from "./expr.ts";
import { invalid, notFound } from "./failure.ts";
import { nextId } from "./ids.ts";
import { getPath, setPath } from "./path.ts";
import type { Registry } from "./registry.ts";

export function validateBinding(stage: Stage, b: BindingInput, registry: Registry): string[] {
  const issues: string[] = [];
  const source = stage.items.find((i) => i.id === b.from.component);
  if (!source) issues.push(`No component "${b.from.component}" to bind from.`);
  const prop = source ? matchProperty(registry.get(source.kind).spec, b.from.property) : undefined;
  if (source && !prop) issues.push(`${source.kind} has no property "${b.from.property}". It exposes: ${Object.keys(registry.get(source.kind).spec.properties).join(", ")}.`);
  if (b.map) {
    const problem = exprIssue(b.map, ["v"]);
    if (problem) issues.push(`map: ${problem}`);
  }

  if (targetsValue(b.to)) {
    if (!(b.to.value in stage.values)) issues.push(`No lesson value "${b.to.value}" to bind to. Define it first; formulas can't be bound to.`);
    if (prop && prop.type !== "number") issues.push(`"${b.from.property}" is ${prop.type}; lesson values are numbers.`);
    return issues;
  }

  const to = b.to;
  const target = stage.items.find((i) => i.id === to.component);
  if (!target) return [...issues, `No component "${to.component}" to bind to.`];
  if (source?.id === target.id) issues.push("A component can't be bound to itself.");
  const input = matchInput(registry.get(target.kind).spec, to.input);
  if (!input) {
    const names = Object.keys(registry.get(target.kind).spec.inputs ?? {});
    issues.push(`${target.kind} has no input "${to.input}". Inputs: ${names.join(", ") || "none"}.`);
  } else if (getPath(target.state, to.input) === undefined) {
    issues.push(`"${to.input}" doesn't exist in ${target.id}'s current state.`);
  }
  if (prop && input && !b.map && prop.type !== input.type) issues.push(`Types differ: ${prop.type} → ${input.type}.`);
  if (b.map && (prop?.type !== "number" || input?.type !== "number")) issues.push("'map' only works between numbers.");
  if (createsCycle(stage.bindings, b)) issues.push(`Binding ${b.from.component} → ${to.component} would create a loop.`);
  return issues;
}

const targetComponent = (b: BindingInput) => (targetsValue(b.to) ? undefined : b.to.component);

function createsCycle(bindings: Binding[], b: BindingInput): boolean {
  const edges = new Map<string, string[]>();
  for (const x of [...bindings, b]) {
    const to = targetComponent(x);
    if (to) edges.set(x.from.component, [...(edges.get(x.from.component) ?? []), to]);
  }
  const start = targetComponent(b);
  const seen = new Set<string>();
  const visit = (n: string): boolean => {
    if (n === b.from.component) return true;
    if (seen.has(n)) return false;
    seen.add(n);
    return (edges.get(n) ?? []).some(visit);
  };
  return start !== undefined && visit(start);
}

export function addBinding(stage: Stage, b: BindingInput, registry: Registry): { stage: Stage; binding: Binding } {
  const issues = validateBinding(stage, b, registry);
  if (issues.length) throw invalid("This binding can't be made", issues);
  if (b.id && stage.bindings.some((x) => x.id === b.id)) throw invalid(`Binding id "${b.id}" is already used.`);
  const binding: Binding = { ...b, id: b.id ?? nextId("link", stage.bindings.map((x) => x.id)) };
  return { stage: { ...stage, bindings: [...stage.bindings, binding] }, binding };
}

export function removeBinding(stage: Stage, id: string): Stage {
  if (!stage.bindings.some((b) => b.id === id)) throw notFound(`No binding "${id}".`);
  return { ...stage, bindings: stage.bindings.filter((b) => b.id !== id) };
}

/**
 * Applies every binding fed by `component`, given its latest values. Returns
 * the stage (the same object if no component changed), lesson values to set, and
 * lesson values left empty: fed by a property the component just cleared (`cleared`,
 * published as null, like an orbit's period once it escapes). Those read "—".
 */
export function propagate(
  stage: Stage,
  component: string,
  values: Record<string, Scalar>,
  registry: Registry,
  cleared: string[] = [],
): { stage: Stage; values: Record<string, number>; emptied: string[] } {
  let next = stage;
  const writes: Record<string, number> = {};
  const emptied: string[] = [];
  for (const b of stage.bindings) {
    if (b.from.component !== component) continue;
    if (!(b.from.property in values)) {
      if (targetsValue(b.to) && cleared.includes(b.from.property)) emptied.push(b.to.value);
      continue;
    }
    const raw = values[b.from.property]!;
    const value = b.map && typeof raw === "number" ? compile(b.map, ["v"])({ v: raw }) : raw;
    if (typeof value === "number" && !Number.isFinite(value)) continue;
    if (targetsValue(b.to)) {
      if (typeof value === "number") writes[b.to.value] = value;
      continue;
    }
    const to = b.to;
    const index = next.items.findIndex((i) => i.id === to.component);
    const target = next.items[index];
    if (!target || getPath(target.state, to.input) === value) continue;
    const state = registry.get(target.kind).spec.state.safeParse(setPath(target.state, to.input, value));
    if (!state.success) continue;
    next = { ...next, items: next.items.with(index, { ...target, state: state.data as Record<string, unknown> }) };
  }
  return { stage: next, values: writes, emptied };
}
