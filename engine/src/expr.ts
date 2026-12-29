import { all, create, type MathNode } from "mathjs";

/**
 * Safe math expressions written by the AI, e.g. "a*sin(b*x)".
 * Parsed with a locked-down math.js; only whitelisted functions, constants
 * and the caller's variables are allowed. Nothing is ever passed to eval.
 */
const math = create(all!, {});
const parse = math.parse.bind(math);

const disabled = (name: string) => () => {
  throw new Error(`${name} is disabled`);
};
math.import(
  Object.fromEntries(["import", "createUnit", "evaluate", "parse", "simplify", "derivative", "resolve", "reviver", "compile"].map((n) => [n, disabled(n)])),
  { override: true },
);

const FUNCTIONS = new Set([
  "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh",
  "sqrt", "cbrt", "abs", "exp", "log", "log10", "log2", "floor", "ceil", "round", "sign", "min", "max", "pow", "mod",
]);
const CONSTANTS = new Set(["pi", "e", "tau"]);
const NODES = new Set(["OperatorNode", "ConstantNode", "SymbolNode", "FunctionNode", "ParenthesisNode", "ConditionalNode"]);
/** Arithmetic, comparison and logic; nothing that reaches matrices, units or strings. */
const OPERATORS = new Set(["+", "-", "*", "/", "^", "%", "mod", "<", ">", "<=", ">=", "==", "!=", "and", "or", "not", "xor"]);
const MAX_LENGTH = 200;

export class ExprError extends Error {}

export type Compiled = (scope: Record<string, number>) => number;

/** Compiles to a function returning a number; tests (a < b) give 1 or 0. */
export function compile(expr: string, variables: readonly string[]): Compiled {
  const code = checked(expr, variables).compile();
  return (scope) => {
    const v = code.evaluate({ ...scope });
    if (typeof v === "boolean") return v ? 1 : 0;
    return typeof v === "number" ? v : Number.NaN;
  };
}

/** Compiles a test such as "abs(qs - qd) < 2"; any non-zero number counts as true. */
export function compileTest(expr: string, variables: readonly string[]): (scope: Record<string, number>) => boolean {
  const f = compile(expr, variables);
  return (scope) => {
    const v = f(scope);
    return Number.isFinite(v) && v !== 0;
  };
}

/** Written as in code, && and || mean "and" and "or". */
const read = (expr: string): MathNode => parse(expr.replace(/&&/g, " and ").replace(/\|\|/g, " or "));

/** The names an expression uses, other than functions and constants. */
export function namesIn(expr: string): string[] {
  const names = new Set<string>();
  read(expr).traverse((n, _path, parent) => {
    if (n.type === "SymbolNode" && !isFunctionName(n, parent)) {
      const name = (n as unknown as { name: string }).name;
      if (!CONSTANTS.has(name)) names.add(name);
    }
  });
  return [...names];
}

// A symbol is a function's own name only when it is that FunctionNode's `fn`; its arguments are ordinary names.
const isFunctionName = (n: MathNode, parent: MathNode | null) => parent?.type === "FunctionNode" && (parent as unknown as { fn: unknown }).fn === n;

function checked(expr: string, variables: readonly string[]): MathNode {
  if (expr.length > MAX_LENGTH) throw new ExprError(`Expression is longer than ${MAX_LENGTH} characters.`);
  let node: MathNode;
  try {
    node = read(expr);
  } catch (e) {
    throw new ExprError(`Can't read "${expr}": ${(e as Error).message}`);
  }
  const allowed = new Set(variables);
  node.traverse((n, _path, parent) => {
    if (!NODES.has(n.type)) throw new ExprError(`"${expr}" uses ${n.type}, which isn't allowed.${n.type === "RangeNode" ? " To quote a value write only its name, {price}: its format is set where the value is defined." : ""}`);
    if (n.type === "FunctionNode") {
      const name = (n as unknown as { fn: { name: string } }).fn.name;
      if (!FUNCTIONS.has(name)) throw new ExprError(`"${name}" isn't an allowed function.`);
    }
    if (n.type === "OperatorNode") {
      const op = (n as unknown as { op: string }).op;
      if (!OPERATORS.has(op)) throw new ExprError(`"${op}" isn't an allowed operator.`);
    }
    if (n.type === "SymbolNode" && !isFunctionName(n, parent)) {
      const name = (n as unknown as { name: string }).name;
      if (!allowed.has(name) && !CONSTANTS.has(name)) {
        throw new ExprError(`"${name}" isn't defined. Use ${[...allowed].join(", ") || "numbers"}${allowed.size ? " or" : ""} pi, e.`);
      }
    }
  });
  return node;
}

/** The error message for an expression, or undefined when it's fine. */
export function exprIssue(expr: string, variables: readonly string[]): string | undefined {
  try {
    compile(expr, variables);
    return undefined;
  } catch (e) {
    return e instanceof ExprError ? e.message : String(e);
  }
}

/** Numeric derivative by central difference. */
export function slope(f: (x: number) => number, x: number, h = 1e-4): number {
  return (f(x + h) - f(x - h)) / (2 * h);
}
