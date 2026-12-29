import { stepOf, type Scope, type ValueDef } from "@explore/protocol";
import type { ScopeModel } from "./scope.ts";

const PER_VALUE = 41;
const LIMIT = 4000;

/**
 * Settings of the named values spread across their ranges (others stay at
 * `base`), worked through every formula. A full grid when it's small enough,
 * otherwise a fixed pseudo-random spread plus every corner, so results repeat.
 */
export function sampleScopes(model: ScopeModel, names: readonly string[], base: Record<string, number> = {}): Scope[] {
  names = names.filter(n => !model.values[n]?.measured);
  const ranges = names.map((n) => model.values[n]).filter((d) => d !== undefined);
  if (!ranges.length) return [model.evaluate(base)];
  const points = ranges.map(settingsOf);
  const size = points.reduce((n, axis) => n * axis.length, 1);
  const settings: number[][] = size <= LIMIT ? grid(points) : [...corners(ranges), ...spread(ranges, LIMIT).map((row) => row.map((v, i) => snap(ranges[i]!, v)))];
  return settings.map((vals) => model.evaluate({ ...base, ...Object.fromEntries(names.map((n, i) => [n, vals[i]!])) }));
}

/** Where a value can be set: every step when there are few (a stepper, a choice, a toggle), else an even spread. */
function settingsOf(d: ValueDef): number[] {
  const step = stepOf(d);
  const steps = step ? Math.round((d.max - d.min) / step) : Infinity;
  if (steps < PER_VALUE) return Array.from({ length: steps + 1 }, (_, i) => Math.min(d.max, d.min + i * step!));
  return Array.from({ length: PER_VALUE }, (_, i) => d.min + ((d.max - d.min) * i) / (PER_VALUE - 1));
}

const snap = (d: ValueDef, v: number): number => {
  const step = stepOf(d);
  return step ? Math.min(d.max, d.min + Math.round((v - d.min) / step) * step) : v;
};

function grid(points: number[][]): number[][] {
  return points.reduce<number[][]>((acc, axis) => acc.flatMap((row) => axis.map((v) => [...row, v])), [[]]);
}

function corners(ranges: { min: number; max: number }[]): number[][] {
  return grid(ranges.map((d) => [d.min, d.max]));
}

function spread(ranges: { min: number; max: number }[], count: number): number[][] {
  let seed = 12345;
  const next = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  return Array.from({ length: count }, () => ranges.map((d) => d.min + (d.max - d.min) * next()));
}
