import { reducedMotion } from "../motion.ts";
import { untrack } from "svelte";

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeInOutSlope = (t: number) => (t < 0.5 ? 12 * t * t : 3 * (-2 * t + 2) ** 2 / 2);
/** Carries a starting speed into a move and lets it die out by the end (Hermite's h10). */
const carry = (t: number) => t * t * t - 2 * t * t + t;
const carrySlope = (t: number) => 3 * t * t - 4 * t + 1;

/** One number on its way: from where it was, at the speed it had, to its target. */
interface Move {
  from: number;
  to: number;
  /** Speed at the start, in units per ms. */
  speed: number;
  start: number;
}

/**
 * Numbers that travel to new targets over a moment instead of jumping: every
 * position in a view, keyed by name ("item3.x"), so items glide when the layout
 * changes and whatever joins them follows exactly (both read the same numbers
 * each frame). `to(targets(layout), animate)` on each new layout; read `current`.
 * Keys that go away keep their last value, for anything still fading out.
 *
 * A new target mid-move doesn't restart from a standstill: a number whose target
 * is unchanged carries on, and one whose target moved sets off from where it is at
 * the speed it had. Layouts that change many times a second (a count stepping up
 * while links draw in) still flow, instead of crawling.
 */
export class Glide {
  current: Record<string, number> = $state.raw({});
  private frame = 0;
  private moves = new Map<string, Move>();

  constructor(private readonly ms = 480) {}

  /** Moves to `target`: smoothly, or at once (a resize, the first draw, reduced motion). */
  to(target: Record<string, number>, animate: boolean): void {
    cancelAnimationFrame(this.frame);
    const from = untrack(() => this.current);
    if (!animate || reducedMotion()) {
      this.moves.clear();
      this.current = { ...from, ...target };
      return;
    }
    const now = performance.now();
    for (const [k, v] of Object.entries(target)) {
      const move = this.moves.get(k);
      if (move && Math.abs(move.to - v) < 1e-6) continue;
      const at = from[k];
      if (at === undefined) continue;
      if (Math.abs(at - v) < 1e-6 && !move) continue;
      const speed = move ? this.speedOf(move, now) : 0;
      this.moves.set(k, { from: at, to: v, speed, start: now });
    }
    // Numbers new to the view start at their place.
    const fresh = Object.fromEntries(Object.entries(target).filter(([k]) => from[k] === undefined));
    if (Object.keys(fresh).length) this.current = { ...from, ...fresh };
    this.tick();
  }

  private speedOf(m: Move, now: number): number {
    const t = Math.min(1, (now - m.start) / this.ms);
    return ((m.to - m.from) * easeInOutSlope(t)) / this.ms + m.speed * carrySlope(t);
  }

  private tick = () => {
    const now = performance.now();
    const next: Record<string, number> = { ...untrack(() => this.current) };
    for (const [k, m] of this.moves) {
      const t = Math.min(1, (now - m.start) / this.ms);
      next[k] = m.from + (m.to - m.from) * easeInOut(t) + m.speed * this.ms * carry(t);
      if (t >= 1) this.moves.delete(k);
    }
    this.current = next;
    if (this.moves.size) this.frame = requestAnimationFrame(this.tick);
  };

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }
}
