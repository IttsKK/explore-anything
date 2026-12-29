import { reducedMotion } from "@explore/kit-core";
import { mix, outline, resample } from "./curve.ts";
import type { XY } from "./matrix.ts";

/**
 * Paths that a step reshapes morph instead of swapping: the old outline and the new one
 * are both resampled by length to the same count of points and mixed, so 3 points can
 * become 64, an open path can close, and a polygon can turn smooth, all in one glide.
 * Paths whose points follow lesson values are drawn as they come and never morph.
 */

export interface PathTarget {
  points: XY[];
  smooth: boolean;
  closed: boolean;
}

const SAMPLES = 120;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const same = (a: PathTarget, b: PathTarget) =>
  a.smooth === b.smooth && a.closed === b.closed && a.points.length === b.points.length && a.points.every((p, i) => Math.abs(p.x - b.points[i]!.x) < 1e-9 && Math.abs(p.y - b.points[i]!.y) < 1e-9);

function dense(t: PathTarget): XY[] {
  const box = t.points.reduce((m, p) => Math.max(m, Math.abs(p.x), Math.abs(p.y)), 1);
  return resample(outline(t.points, t.smooth, t.closed, box / 300).dense, SAMPLES);
}

export class Morphs {
  /** Bumped every frame while any morph runs, so whatever reads `view` redraws. */
  private now = $state(0);
  private targets = new Map<string, PathTarget>();
  private runs = new Map<string, { from: XY[]; to: XY[]; start: number; closed: boolean }>();
  private frame = 0;

  constructor(private readonly ms = 520) {}

  /** What to draw for a path now: its points, or mid-morph a dense polyline. Reactive. */
  view(key: string, raw: PathTarget): { points: XY[]; morphing: boolean } {
    const now = this.now;
    const run = this.runs.get(key);
    if (run) {
      const t = Math.min(1, (now - run.start) / this.ms);
      if (t < 1) return { points: mix(run.from, run.to, ease(t)), morphing: true };
    }
    return { points: (this.targets.get(key) ?? raw).points, morphing: false };
  }

  /** Called with the step-set paths after each change (not inside a derivation): starts morphs for those that changed. */
  update(paths: Map<string, PathTarget>, animate: boolean): void {
    const start = performance.now();
    let started = false;
    let moved = false;
    for (const [key, next] of paths) {
      const before = this.targets.get(key);
      this.targets.set(key, next);
      if (before && same(before, next)) continue;
      moved = true;
      if (!before || !animate || reducedMotion()) {
        this.runs.delete(key);
        continue;
      }
      const run = this.runs.get(key);
      const t = run ? Math.min(1, (start - run.start) / this.ms) : 1;
      const from = run && t < 1 ? mix(run.from, run.to, ease(t)) : dense(before);
      this.runs.set(key, { from, to: dense(next), start, closed: next.closed });
      started = true;
    }
    for (const key of [...this.targets.keys()]) if (!paths.has(key)) this.targets.delete(key);
    if (started) this.loop();
    else if (moved) this.now = start;
  }

  private loop(): void {
    cancelAnimationFrame(this.frame);
    const step = () => {
      this.now = performance.now();
      for (const [key, run] of this.runs) if (this.now - run.start >= this.ms) this.runs.delete(key);
      if (this.runs.size) this.frame = requestAnimationFrame(step);
    };
    step();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }
}
