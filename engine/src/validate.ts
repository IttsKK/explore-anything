import { matchProperty, predicatesOf, type Condition, type Item, type Stage } from "@explore/protocol";
import type { z } from "zod";
import { invalid } from "./failure.ts";
import type { Registry } from "./registry.ts";
import type { ScopeModel } from "./scope.ts";

/** Formats zod issues as short lines the AI can act on. */
export function issuesOf(error: z.ZodError, prefix: string): string[] {
  return error.issues.map((i) => `${prefix}${i.path.length ? "." + i.path.join(".") : ""}: ${i.message}`);
}

export function parseState(registry: Registry, kind: string, state: unknown, where: string): Record<string, unknown> {
  const { spec } = registry.get(kind);
  const parsed = spec.state.safeParse(state);
  if (!parsed.success) throw invalid(`Invalid state for ${kind}`, issuesOf(parsed.error, `${where}.state`));
  return parsed.data as Record<string, unknown>;
}

export function parseDisplay(registry: Registry, kind: string, display: unknown, where: string): Record<string, unknown> {
  const { spec } = registry.get(kind);
  const parsed = spec.display.safeParse(display);
  if (!parsed.success) throw invalid(`Invalid display options for ${kind}`, issuesOf(parsed.error, `${where}.display`));
  return parsed.data as Record<string, unknown>;
}

function findItem(items: Item[], id: string): Item | undefined {
  return items.find((i) => i.id === id);
}

/** Problems with a condition: names it uses, or properties components don't expose. */
export function validateCondition(condition: Condition, stage: Stage, model: ScopeModel, registry: Registry): string[] {
  if (typeof condition === "string") {
    const problem = model.issue(condition);
    return problem ? [problem] : [];
  }
  const issues: string[] = [];
  for (const p of predicatesOf(condition)) {
    const item = findItem(stage.items, p.component);
    if (!item) {
      issues.push(`No component "${p.component}" on the stage.`);
      continue;
    }
    const prop = matchProperty(registry.get(item.kind).spec, p.property);
    if (!prop) {
      const names = Object.keys(registry.get(item.kind).spec.properties).join(", ");
      issues.push(`${item.kind} has no checkable property "${p.property}". It exposes: ${names}.`);
      continue;
    }
    const numericOp = !["eq", "ne"].includes(p.op);
    if (prop.type !== "number" && numericOp) issues.push(`"${p.property}" is ${prop.type}; "${p.op}" needs a number.`);
    if (prop.type !== typeof p.value) issues.push(`"${p.property}" is ${prop.type} but value is ${typeof p.value}.`);
  }
  return issues;
}

// Compare authored fields with schema output only at write time. Keep old workspaces replayable.
export function ignoredFields(input: unknown, parsed: unknown, path: string): string[] {
  const ignored = new Set<string>();
  function visit(raw: unknown, value: unknown, at: string) {
    if (!raw || !value || typeof raw !== "object" || typeof value !== "object" || ignored.size >= 5) return;
    for (const [key, child] of Object.entries(raw)) {
      if (ignored.size >= 5) break;
      const next = Array.isArray(raw) ? at + "[]" : at + "." + key;
      if (!Object.hasOwn(value,key)) ignored.add(next);
      else visit(child, (value as Record<string,unknown>)[key],next);
    }
  }
  visit(input,parsed,path);
  return ignored.size ? ["Ignored unsupported fields: " + [...ignored].join(", ") + ". Check list_kits for the exact component schema."] : [];
}
