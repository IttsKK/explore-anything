import { predicatesOf, type Condition, type Predicate, type Scalar, type Scope } from "@explore/protocol";
import type { ScopeModel } from "./scope.ts";

export type ValueLookup = (component: string, property: string) => Scalar | undefined;

const DEFAULT_TOLERANCE = 1e-9;

export function evaluatePredicate(p: Predicate, lookup: ValueLookup): boolean {
  const actual = lookup(p.component, p.property);
  if (actual === undefined) return false;
  if (typeof actual !== "number" || typeof p.value !== "number") {
    if (p.op === "eq") return actual === p.value;
    if (p.op === "ne") return actual !== p.value;
    return false;
  }
  const tol = p.tolerance ?? DEFAULT_TOLERANCE;
  switch (p.op) {
    case "eq":
      return Math.abs(actual - p.value) <= tol;
    case "ne":
      return Math.abs(actual - p.value) > tol;
    case "lt":
      return actual < p.value;
    case "lte":
      return actual <= p.value + tol;
    case "gt":
      return actual > p.value;
    case "gte":
      return actual >= p.value - tol;
    case "between":
      return actual >= p.value - tol && actual <= (p.max ?? p.value) + tol;
  }
}

/** Whether a condition holds: tests over lesson values use `scope`, component predicates use `lookup`. */
export function evaluateCondition(c: Condition, lookup: ValueLookup, scope: Scope, model: ScopeModel): boolean {
  if (typeof c === "string") {
    try {
      return model.test(c)(scope);
    } catch {
      return false;
    }
  }
  return predicatesOf(c).every((p) => evaluatePredicate(p, lookup));
}
