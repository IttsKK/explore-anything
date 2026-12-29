import { formulaParts, type FormulaDef, type Scope, type ValueDef } from "@explore/protocol";
import { compile, exprIssue, namesIn, type Compiled } from "./expr.ts";
import { invalid } from "./failure.ts";

/** Names an expression can't use for a value or formula: they already mean something. */
const RESERVED = new Set(["pi", "e", "tau", "true", "false", "and", "or", "not", "xor", "mod"]);

/** A lesson's values and formulas, checked and compiled once, evaluated many times. */
export class ScopeModel {
  /** Every name, values first, then formulas in the order they're worked out. */
  readonly names: string[];
  private readonly order: { name: string; f: Compiled }[];
  private readonly compiled = new Map<string, Compiled>();

  constructor(
    readonly values: Record<string, ValueDef>,
    readonly formulas: Record<string, FormulaDef>,
  ) {
    const issues = scopeIssues(values, formulas);
    if (issues.length) throw invalid("The lesson's values and formulas don't work as written", issues);
    const ordered = orderFormulas(formulas);
    const names = Object.keys(values);
    this.order = ordered.map((name) => {
      const f = compile(formulaParts(formulas[name]!).expr, [...names, ...Object.keys(formulas)]);
      return { name, f };
    });
    this.names = [...names, ...ordered];
  }

  /** Works out every formula from the given values (missing ones use their defaults). */
  evaluate(current: Record<string, number> = {}): Scope {
    const scope: Scope = {};
    for (const [name, def] of Object.entries(this.values)) scope[name] = current[name] ?? def.value;
    for (const { name, f } of this.order) scope[name] = f(scope);
    return scope;
  }

  /** The format a name was given, if any. */
  formatOf(name: string): string | undefined {
    const value = this.values[name];
    if (value) return value.format;
    const formula = this.formulas[name];
    return formula === undefined ? undefined : formulaParts(formula).format;
  }

  has(name: string): boolean {
    return name in this.values || name in this.formulas;
  }

  /** Compiles an expression over this scope; throws a readable error if it can't. */
  expression(expr: string): Compiled {
    let f = this.compiled.get(expr);
    if (!f) this.compiled.set(expr, (f = compile(expr, this.names)));
    return f;
  }

  /** A test such as "abs(qs - qd) < 2"; any non-zero result counts as true. */
  test(expr: string): (scope: Scope) => boolean {
    const f = this.expression(expr);
    return (scope) => {
      const v = f(scope);
      return Number.isFinite(v) && v !== 0;
    };
  }

  issue(expr: string): string | undefined {
    return exprIssue(expr, this.names);
  }

  /** Keeps a value within its range. */
  clamp(name: string, v: number): number {
    const def = this.values[name];
    if (!def || def.measured) return v;
    return Math.min(def.max, Math.max(def.min, v));
  }
}

export const EMPTY_SCOPE = new ScopeModel({}, {});

export function scopeIssues(values: Record<string, ValueDef>, formulas: Record<string, FormulaDef>): string[] {
  const issues: string[] = [];
  const all = [...Object.keys(values), ...Object.keys(formulas)];
  for (const name of all) if (RESERVED.has(name)) issues.push(`"${name}" already means something; pick another name.`);
  for (const name of Object.keys(formulas)) if (name in values) issues.push(`"${name}" is both a value and a formula.`);
  for (const [name, def] of Object.entries(formulas)) {
    const problem = exprIssue(formulaParts(def).expr, all);
    if (problem) issues.push(`formula ${name}: ${problem}`);
  }
  if (!issues.length) {
    const loop = findLoop(formulas);
    if (loop) issues.push(`Formulas depend on each other in a loop: ${loop.join(" → ")}.`);
  }
  return issues;
}

const depsOf = (formulas: Record<string, FormulaDef>, name: string) => namesIn(formulaParts(formulas[name]!).expr).filter((n) => n in formulas);

function orderFormulas(formulas: Record<string, FormulaDef>): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    for (const dep of depsOf(formulas, name)) visit(dep);
    order.push(name);
  };
  Object.keys(formulas).forEach(visit);
  return order;
}

function findLoop(formulas: Record<string, FormulaDef>): string[] | undefined {
  const state = new Map<string, "open" | "done">();
  const path: string[] = [];
  const visit = (name: string): string[] | undefined => {
    if (state.get(name) === "done") return undefined;
    if (state.get(name) === "open") return [...path.slice(path.indexOf(name)), name];
    state.set(name, "open");
    path.push(name);
    for (const dep of depsOf(formulas, name)) {
      const loop = visit(dep);
      if (loop) return loop;
    }
    path.pop();
    state.set(name, "done");
    return undefined;
  };
  for (const name of Object.keys(formulas)) {
    const loop = visit(name);
    if (loop) return loop;
  }
  return undefined;
}

/** Lesson values an expression comes down to, through the formulas it uses. */
export function valuesUnder(expr: string, model: ScopeModel, seen = new Set<string>()): Set<string> {
  const out = new Set<string>();
  for (const name of namesIn(expr)) {
    if (seen.has(name)) continue;
    seen.add(name);
    if (name in model.values) out.add(name);
    else if (name in model.formulas) for (const v of valuesUnder(formulaParts(model.formulas[name]!).expr, model, seen)) out.add(v);
  }
  return out;
}

