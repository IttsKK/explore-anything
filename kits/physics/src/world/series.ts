import { ticks } from "@explore/kit-core";
import { DT, type Run } from "./run.ts";
import { energyAtFrame, heightAt, kineticAt } from "./sample.ts";

/**
 * A measure over a whole run, for the graph strip: sampled at even times from
 * 0 to `until`, straight from the run's steps.
 */

export const SAMPLES = 200;

// Sampled series, per run, kept until the run is worked out further: a graph redraws every
// frame of a glide, but each run's series is worked out once.
const cache = new WeakMap<Run, Map<string, { frames: number; values: Float64Array }>>();

export function seriesOf(run: Run, of: string, until: number, n = SAMPLES): Float64Array {
  let byRun = cache.get(run);
  if (!byRun) cache.set(run, (byRun = new Map()));
  const key = `${of} ${until} ${n}`;
  const hit = byRun.get(key);
  if (hit && hit.frames === run.frames) return hit.values;
  const values = sample(run, of, until, n);
  byRun.set(key, { frames: run.frames, values });
  return values;
}

function sample(run: Run, of: string, until: number, n: number): Float64Array {
  const out = new Float64Array(n + 1);
  const at = (k: number) => Math.min(run.frames - 1, Math.round((until * k) / n / DT));
  const world = of.startsWith("energy.") || of.startsWith("momentum.");
  const [id, what] = of.split(".") as [string, string];
  const i = run.setup.bodies.findIndex((b) => b.id === id);
  if (!world && i < 0) return out.fill(NaN);
  const start = world ? energyAtFrame(run, 0) : undefined;
  for (let k = 0; k <= n; k++) {
    const f = at(k);
    if (world) {
      if (of.startsWith("momentum.")) {
        const axis = of.endsWith("x") ? 3 : 4;
        out[k] = run.setup.bodies.reduce((sum, b, j) => sum + b.mass * run.at(f, j, axis), 0);
        continue;
      }
      const e = energyAtFrame(run, f);
      const total = e.kinetic + e.stored;
      out[k] = { "energy.kinetic": e.kinetic, "energy.stored": e.stored, "energy.total": total, "energy.lost": Math.max(0, start!.kinetic + start!.stored - total) }[of] ?? NaN;
      continue;
    }
    out[k] = bodyMeasure(run, i, f, what);
  }
  return out;
}

function bodyMeasure(run: Run, i: number, f: number, what: string): number {
  const b = run.setup.bodies[i]!;
  const v = (field: number) => run.at(f, i, field);
  switch (what) {
    case "x":
      return v(0);
    case "y":
      return v(1);
    case "vx":
      return v(3);
    case "vy":
      return v(4);
    case "speed":
      return Math.hypot(v(3), v(4));
    case "ke":
      return kineticAt(b, v(3), v(4), v(5));
    case "height":
      return heightAt(run.setup, b, v(0), v(1), v(2));
    default:
      return NaN;
  }
}

/** Whether two series differ by more than `frac` of `span` anywhere. */
export function differs(a: Float64Array, b: Float64Array, span: number, frac = 0.01): boolean {
  for (let k = 0; k < a.length; k++) if (Math.abs(a[k]! - b[k]!) > span * frac) return true;
  return false;
}

/** A y range that holds every series, with round ends and zero in it when it's near. */
export function rangeOf(all: Float64Array[]): { lo: number; hi: number; ticks: number[] } {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of all) for (const v of s) if (Number.isFinite(v)) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
  if (!Number.isFinite(lo)) [lo, hi] = [0, 1];
  // Resting contacts sit a hair below zero: don't let that open up a whole tick below the axis.
  if (lo < 0 && -lo < (hi - lo) * 0.03) lo = 0;
  // Zero is always in view, so a nearly flat line looks flat instead of zoomed into a wiggle.
  if (lo > 0) lo = 0;
  if (hi < 0) hi = 0;
  if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1];
  // A little room above and below, but no rounding out to a whole tick: the lines fill the strip.
  const pad = (hi - lo) * 0.04;
  const l2 = lo === 0 ? 0 : lo - pad;
  const h2 = hi === 0 ? 0 : hi + pad;
  return { lo: l2, hi: h2, ticks: ticks([l2, h2], 4) };
}

/** The unit a measure is in. */
export function unitOf(of: string): string {
  const what = of.split(".").at(-1)!;
  if (of.startsWith("energy.") || what === "ke") return "J";
  if (of.startsWith("momentum.")) return "kg·m/s";
  return ["vx", "vy", "speed"].includes(what) ? "m/s" : "m";
}

/** How a measure reads in a legend: "hammer height", "kinetic energy". */
export function nameOf(of: string, labelOf: (id: string) => string): string {
  const [id, what] = of.split(".") as [string, string];
  const words: Record<string, string> = { x: "x", y: "height", height: "height", vx: "speed across", vy: "speed up", speed: "speed", ke: "kinetic energy", kinetic: "kinetic energy", stored: "stored energy", lost: "energy lost", total: "total energy" };
  if (id === "energy") return words[what] ?? what;
  if (id === "momentum") return `momentum ${what}`;
  return `${labelOf(id)} ${words[what] ?? what}`;
}
