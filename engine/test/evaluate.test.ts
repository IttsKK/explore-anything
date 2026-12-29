import { describe, expect, it } from "vitest";
import { evaluateCondition, evaluatePredicate, ScopeModel } from "../src/index.ts";

const model = new ScopeModel({ p: { value: 3, min: 0, max: 10 } }, { q: "2*p" });
const scope = model.evaluate();

const values: Record<string, number | string | boolean> = { "d.value": 2.03, "d.label": "hi", "d.on": true };
const lookup = (c: string, p: string) => values[`${c}.${p}`];

describe("evaluatePredicate", () => {
  it("respects tolerance for eq", () => {
    expect(evaluatePredicate({ component: "d", property: "value", op: "eq", value: 2 }, lookup)).toBe(false);
    expect(evaluatePredicate({ component: "d", property: "value", op: "eq", value: 2, tolerance: 0.05 }, lookup)).toBe(true);
  });

  it("handles ranges and inequalities", () => {
    expect(evaluatePredicate({ component: "d", property: "value", op: "between", value: 1, max: 3 }, lookup)).toBe(true);
    expect(evaluatePredicate({ component: "d", property: "value", op: "lt", value: 2 }, lookup)).toBe(false);
    expect(evaluatePredicate({ component: "d", property: "value", op: "gte", value: 2.03 }, lookup)).toBe(true);
  });

  it("compares strings and booleans by equality only", () => {
    expect(evaluatePredicate({ component: "d", property: "label", op: "eq", value: "hi" }, lookup)).toBe(true);
    expect(evaluatePredicate({ component: "d", property: "on", op: "gt", value: true }, lookup)).toBe(false);
  });

  it("is false for unknown values", () => {
    expect(evaluatePredicate({ component: "x", property: "value", op: "eq", value: 0 }, lookup)).toBe(false);
  });

  it("requires every predicate in an 'all' condition", () => {
    const all = { all: [{ component: "d", property: "value", op: "gt" as const, value: 2 }, { component: "d", property: "label", op: "eq" as const, value: "no" }] };
    expect(evaluateCondition(all, lookup, scope, model)).toBe(false);
  });

  it("tests lesson values written as expressions", () => {
    expect(evaluateCondition("q > 5 and p == 3", lookup, scope, model)).toBe(true);
    expect(evaluateCondition("abs(q - 7) < 0.5", lookup, scope, model)).toBe(false);
  });
});
