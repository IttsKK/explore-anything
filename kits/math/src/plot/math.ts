import { compile, slope } from "@explore/kit-core";
import type { PlotState } from "./spec.ts";

export type Fn1 = (x: number) => number;

/** Compiles every function with the current param values bound. */
export function bindFunctions(state: PlotState): Fn1[] {
  const names = Object.keys(state.params);
  const scope = Object.fromEntries(names.map((n) => [n, state.params[n]!.value]));
  return state.functions.map((f) => {
    const run = compile(f.expr, ["x", ...names]);
    return (x: number) => run({ ...scope, x });
  });
}

export interface ResolvedPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  slope?: number;
  draggable: boolean;
  on?: number;
}

export function resolvePoints(state: PlotState, fns: Fn1[]): ResolvedPoint[] {
  return state.points.map((p) => {
    const f = p.on !== undefined ? fns[p.on] : undefined;
    const base = { id: p.id, label: p.label ?? p.id, x: p.x, draggable: p.draggable };
    if (!f) return { ...base, y: p.y ?? 0 };
    return { ...base, y: f(p.x), slope: slope(f, p.x), on: p.on! };
  });
}

type Range = [number, number];

/**
 * Where along a curve its name goes: a fraction `t` of the way along the
 * stretch of it that's in view at the right (0.85 by default, near its end).
 * Both ends of that stretch are found exactly (sampled, then bisected), so as
 * sliders move the curve the spot glides instead of jumping.
 */
export function labelX(f: Fn1, [x0, x1]: Range, [y0, y1]: Range, t = 0.85): number {
  const inside = (x: number) => {
    const y = f(x);
    return Number.isFinite(y) && y >= y0 && y <= y1;
  };
  /** The exact edge between an inside x and an outside x. */
  const edge = (inX: number, outX: number) => {
    for (let i = 0; i < 40; i++) {
      const mid = (inX + outX) / 2;
      if (inside(mid)) inX = mid;
      else outX = mid;
    }
    return inX;
  };
  const n = 240;
  const at = (k: number) => x1 - ((x1 - x0) * k) / n;
  let k = 0;
  while (k <= n && !inside(at(k))) k++;
  if (k > n) return x1;
  const right = k === 0 ? x1 : edge(at(k), at(k - 1));
  while (k <= n && inside(at(k))) k++;
  const left = k > n ? x0 : edge(at(k - 1), at(k));
  return left + (right - left) * t;
}

/** The curves that would hide curve `i` lying on top of it: solid ones over a dashed one, else earlier ones. */
export function above(functions: { dashed?: boolean }[], i: number): number[] {
  const f = functions[i]!;
  return functions.flatMap((g, j) => (j !== i && (f.dashed && !g.dashed ? true : !!f.dashed === !!g.dashed && j < i) ? [j] : []));
}

/**
 * Whether two curves lie on top of each other across the view, within `tol` (y units),
 * wherever both are drawn inside it: a dashed "before" curve left exactly under the live one.
 */
export function coincide(f: Fn1, g: Fn1, [x0, x1]: Range, [y0, y1]: Range, tol: number): boolean {
  let shared = 0;
  for (let k = 0; k <= 48; k++) {
    const x = x0 + ((x1 - x0) * k) / 48;
    const a = f(x);
    const b = g(x);
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.min(a, b) > y1 || Math.max(a, b) < y0) continue;
    if (Math.abs(a - b) > tol) return false;
    shared++;
  }
  return shared >= 4;
}

/** Each function limited to its domain: NaN outside it, so nothing is drawn or shaded there. */
export function limitToDomains(state: PlotState, fns: Fn1[]): Fn1[] {
  return fns.map((f, i) => {
    const d = state.functions[i]?.domain;
    if (!d) return f;
    const [lo, hi] = d[0] <= d[1] ? d : [d[1], d[0]];
    return (x: number) => (x >= lo && x <= hi ? f(x) : Number.NaN);
  });
}

export interface Fn2 {
  x: Fn1;
  y: Fn1;
}

/** Compiles every parametric or polar curve, in t, with the current param values bound. */
export function bindCurves(state: PlotState): Fn2[] {
  const names = Object.keys(state.params).filter((n) => n !== "t");
  const scope = Object.fromEntries(names.map((n) => [n, state.params[n]!.value]));
  const vars = ["t", ...names];
  const run = (expr: string) => {
    const f = compile(expr, vars);
    return (t: number) => f({ ...scope, t });
  };
  return state.curves.map((c) => {
    if (c.r !== undefined) {
      const r = run(c.r);
      return { x: (t) => r(t) * Math.cos(t), y: (t) => r(t) * Math.sin(t) };
    }
    return { x: run(c.x!), y: run(c.y!) };
  });
}

export type Rule = "left" | "right" | "mid";

/** One Riemann rectangle: from x0 to x1, as tall (signed) as the curve where the rule samples it. */
export interface Bar {
  x0: number;
  x1: number;
  y: number;
}

/** n rectangles (rounded, at least one) across [a, b]; where the curve isn't defined a rectangle is flat. */
export function riemann(f: Fn1, a: number, b: number, n: number, rule: Rule): Bar[] {
  const count = Math.max(1, Math.min(100, Math.round(n) || 1));
  const w = (b - a) / count;
  return Array.from({ length: count }, (_, k) => {
    const x0 = a + k * w;
    const x1 = x0 + w;
    const y = f(rule === "left" ? x0 : rule === "right" ? x1 : (x0 + x1) / 2);
    return { x0, x1, y: Number.isFinite(y) ? y : 0 };
  });
}

/** The rectangles' total: signed, and negative when they run right to left. */
export const riemannSum = (bars: Bar[]): number => bars.reduce((s, r) => s + (r.x1 - r.x0) * r.y, 0);

/** ∫ f from a to b by Simpson's rule; where f isn't defined it counts as 0. */
export function integral(f: Fn1, a: number, b: number, n = 600): number {
  if (a === b) return 0;
  const h = (b - a) / n;
  const at = (x: number) => {
    const y = f(x);
    return Number.isFinite(y) ? y : 0;
  };
  let s = at(a) + at(b);
  for (let k = 1; k < n; k++) s += at(a + k * h) * (k % 2 ? 4 : 2);
  return (s * h) / 3;
}

/**
 * The outline of a shaded region between a lower and an upper edge, both
 * sampled across [a, b]: along the top left to right, back along the bottom.
 * Edges that run off to infinity are held a view's height beyond it (the clip
 * hides the rest); where an edge isn't defined the region closes up.
 */
export function regionOutline(lower: Fn1, upper: Fn1, a: number, b: number, [y0, y1]: Range, samples = 200): { xs: number[]; ys: number[] } {
  const span = y1 - y0;
  const hold = (y: number) => Math.min(y1 + span, Math.max(y0 - span, y));
  const xs: number[] = [];
  const tops: number[] = [];
  const bottoms: number[] = [];
  for (let k = 0; k <= samples; k++) {
    const x = a + ((b - a) * k) / samples;
    let lo = lower(x);
    let hi = upper(x);
    if (Number.isNaN(lo) && Number.isNaN(hi)) lo = hi = 0;
    else if (Number.isNaN(lo)) lo = hi;
    else if (Number.isNaN(hi)) hi = lo;
    xs.push(x);
    tops.push(hold(hi));
    bottoms.push(hold(lo));
  }
  return { xs: [...xs, ...[...xs].reverse()], ys: [...tops, ...bottoms.reverse()] };
}

/**
 * The params that get their own slider: every one except those whose value a lesson
 * expression drives ({"=": "a"}), which already has a lesson control or formula that wins
 * on the next frame. Standalone params in the same plot keep their native slider.
 */
export function sliderParams<P>(params: [string, P][], isLive: (path: string) => boolean): [string, P][] {
  return params.filter(([name]) => !isLive(`params.${name}.value`));
}
