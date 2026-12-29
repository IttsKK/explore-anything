import { isLiveField, LIVE_KEY, type Item, type Scope } from "@explore/protocol";
import { getPath, segmentFor, setPath } from "./path.ts";
import type { ScopeModel } from "./scope.ts";

/**
 * Finds every {"=": formula} written into a component's state. Returns the
 * paths and formulas, and the state with each one replaced by its value now.
 */
export function extractLive(state: Record<string, unknown>, scope: Scope, model: ScopeModel, prefix = ""): { state: Record<string, unknown>; live: Record<string, string> } {
  const live: Record<string, string> = {};
  const walk = (node: unknown, path: string): unknown => {
    if (isLiveField(node)) {
      const expr = node[LIVE_KEY].trim();
      live[path] = expr;
      return model.expression(expr)(scope);
    }
    if (Array.isArray(node)) return node.map((el, i) => walk(el, join(path, segmentFor(el, i))));
    if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, join(path, k))]));
    return node;
  };
  return { state: walk(state, prefix) as Record<string, unknown>, live };
}

const join = (a: string, b: string) => (a ? `${a}.${b}` : b);

/** Lesson values a component's own text quotes as {name}. TeX braces (x^{n}) and the component's own ids (a diagram counts those) are left alone. */
const unfilled = (text: string, model: ScopeModel, ids: Set<string>): string[] =>
  [...text.matchAll(/(?<![\w^\\}])\{\s*([A-Za-z]\w*)\s*\}/g)].map((m) => m[1]!).filter((name) => model.has(name) && !ids.has(name));

function idsIn(node: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(node)) node.forEach((el) => idsIn(el, found));
  else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node)) {
      if (k === "id" && typeof v === "string") found.add(v);
      else idsIn(v, found);
    }
  return found;
}

/** Problems with the formulas in a component's state, one line each. */
export function liveIssues(state: Record<string, unknown>, model: ScopeModel, where: string): string[] {
  const issues: string[] = [];
  const ids = idsIn(state);
  const walk = (node: unknown, path: string) => {
    if (typeof node === "string") {
      if (!/(^|\.)code$/.test(path)) issues.push(...unfilled(node, model, ids).map((name) => `${where}.${path}: {${name}} isn't filled in here, so the learner would read "{${name}}". Name the thing in plain words, and quote the number in the step's text.`));
    } else if (isLiveField(node)) {
      const problem = model.issue(node[LIVE_KEY].trim());
      if (problem) issues.push(`${where}.${path}: ${problem}`);
    } else if (Array.isArray(node)) node.forEach((el, i) => walk(el, join(path, segmentFor(el, i))));
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) walk(v, join(path, k));
  };
  walk(state, "");
  return issues;
}

/** The item's state with every live field worked out for `scope`; the same object when nothing changed. */
export function resolveLive(item: Item, scope: Scope, model: ScopeModel): Record<string, unknown> {
  let state = item.state;
  for (const [path, expr] of Object.entries(item.live ?? {})) {
    const value = model.expression(expr)(scope);
    if (!Number.isFinite(value) || getPath(state, path) === value) continue;
    try {
      state = setPath(state, path, value);
    } catch {
      // The field went away (e.g. its element was removed); the formula has nothing to drive.
    }
  }
  return state;
}

/**
 * After the learner changed a component, the values to set for live fields
 * they moved: a field written as a bare value name ({"=": "p"}) sets that value.
 */
export function writesFrom(item: Item, before: Record<string, unknown>, after: Record<string, unknown>, model: ScopeModel): Record<string, number> {
  const writes: Record<string, number> = {};
  for (const [path, expr] of Object.entries(item.live ?? {})) {
    const now = getPath(after, path);
    if (typeof now !== "number" || now === getPath(before, path) || !(expr in model.values)) continue;
    writes[expr] = model.clamp(expr, now);
  }
  return writes;
}

/** Keeps live entries outside the replaced top-level keys, and adds the new ones. */
export function mergeLive(previous: Record<string, string> | undefined, replacedKeys: string[], added: Record<string, string>): Record<string, string> | undefined {
  const kept = Object.entries(previous ?? {}).filter(([path]) => !replacedKeys.includes(path.split(".")[0]!));
  const merged = { ...Object.fromEntries(kept), ...added };
  return Object.keys(merged).length ? merged : undefined;
}
