import { reducedMotion } from "@explore/kit-core";

/**
 * Labels follow their shapes frame by frame, but when one moves to a different spot
 * (something ran into it) it glides there instead of jumping: it starts from where it
 * was and the gap closes over a moment.
 */
export class Settle {
  private now = $state(0);
  private runs = new Map<string, { dx: number; dy: number; start: number }>();
  private last = new Map<string, { spot: number; x: number; y: number }>();
  private frame = 0;

  constructor(private readonly ms = 320) {}

  /** Where to draw a label placed at (x, y) now. Reactive. */
  at(key: string, x: number, y: number): { x: number; y: number } {
    const run = this.runs.get(key);
    if (!run) return { x, y };
    const t = Math.min(1, (this.now - run.start) / this.ms);
    const k = 1 - (1 - (1 - t) ** 3);
    return { x: x + run.dx * k, y: y + run.dy * k };
  }

  /** After each placement (not inside a derivation): starts a glide for any label that changed spot. */
  update(spots: Iterable<{ id: string; spot: number; x: number; y: number }>, animate: boolean): void {
    const start = performance.now();
    let started = false;
    const seen = new Set<string>();
    for (const p of spots) {
      seen.add(p.id);
      const before = this.last.get(p.id);
      if (before && before.spot !== p.spot && animate && !reducedMotion()) {
        const from = this.at(p.id, before.x, before.y);
        this.runs.set(p.id, { dx: from.x - p.x, dy: from.y - p.y, start });
        started = true;
      } else if (!animate) this.runs.delete(p.id);
      this.last.set(p.id, { spot: p.spot, x: p.x, y: p.y });
    }
    for (const key of [...this.last.keys()]) if (!seen.has(key)) this.last.delete(key);
    if (started) this.loop();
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
