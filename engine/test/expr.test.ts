import { describe, expect, it } from "vitest";
import { compile, compileTest, exprIssue, namesIn, slope } from "../src/index.ts";

describe("expressions", () => {
  it("evaluates allowed math with variables", () => {
    expect(compile("a*sin(x) + 2x", ["a", "x"])({ a: 2, x: Math.PI / 2 })).toBeCloseTo(2 + Math.PI);
    expect(compile("x^2", ["x"])({ x: 3 })).toBe(9);
  });

  it("rejects unknown names, assignments and escapes", () => {
    expect(exprIssue("y*2", ["x"])).toMatch(/"y" isn't defined/);
    expect(exprIssue("x = 2", ["x"])).toMatch(/AssignmentNode/);
    expect(exprIssue("f(x) = x", ["x"])).toBeDefined();
    expect(exprIssue("import({}, {})", ["x"])).toMatch(/isn't an allowed function/);
    expect(exprIssue("evaluate(\"1\")", [])).toBeDefined();
    expect(exprIssue("x.constructor", ["x"])).toBeDefined();
    expect(exprIssue("[1,2]", [])).toBeDefined();
    expect(exprIssue("cos(t)", [])).toMatch(/"t" isn't defined/);
    expect(exprIssue("max(a, b)", ["a"])).toMatch(/"b" isn't defined/);
    expect(exprIssue("sin(x) + max(x, 1)", ["x"])).toBeUndefined();
  });

  it("tests comparisons and choices, but not other operators", () => {
    expect(compileTest("a < b and b <= 3", ["a", "b"])({ a: 1, b: 3 })).toBe(true);
    expect(compile("a > 1 ? 10 : 20", ["a"])({ a: 2 })).toBe(10);
    expect(exprIssue("a!", ["a"])).toMatch(/operator/);
    expect(exprIssue("2 cm to inch", [])).toBeDefined();
  });

  it("lists the names an expression uses", () => {
    expect(namesIn("max(qs, qd) - 2*pi*r").sort()).toEqual(["qd", "qs", "r"]);
  });

  it("differentiates numerically", () => {
    expect(slope((x) => x * x, 1.5)).toBeCloseTo(3, 5);
  });
});
