import { reducedMotion } from "@explore/kit-core";
import { runFor } from "./cache.ts";
import type { Run } from "./run.ts";
import type { Setup } from "./setup.ts";

/**
 * Keeps a world's run ready to draw. Looking up a moment costs nothing; a new
 * setup is worked out up to the time on screen within a small budget each
 * frame, then shown, gliding from the old run to the new one. The rest of the
 * run is worked out in idle chunks. So a mass that glides, or a launch being
 * dragged, never stalls a frame, however long the run.
 */

/** Script time a world may spend working out runs per frame, ms (drawing the frame takes about 1 ms more). */
export const BUDGET_MS = 2;
/** While the learner drags a start, the run is all that's moving: it gets more of the frame, so the dashed path ahead is whole on the next frame. */
export const EAGER_MS = 8;
/** A run switch glides this long when it follows a single change, and this long when changes stream in. */
const GLIDE_MS = 480;
const STREAM_MS = 140;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class Runner {
  /** The run being drawn. */
  shown: Run | undefined = $state.raw(undefined);
  /** The run it's gliding from, while `mix` < 1. */
  from: Run | undefined = $state.raw(undefined);
  /** How far the glide from `from` to `shown` has got, eased, 0–1. */
  mix = $state(1);
  /** Bumped when the shown run is worked out further, so what's drawn from it updates. */
  version = $state(0);
  /** Set while the learner drags: runs get EAGER_MS a frame. */
  eager = false;
  /** The latest run worked out to `until`: a dashed path drawn from it is whole, never half grown. */
  whole: Run | undefined = $state.raw(undefined);

  private wanted: Setup | undefined;
  private pending: Run | undefined;
  /** Whether the pending run, once shown, glides in (a jump is waiting in it). */
  private jump = false;
  private time = 0;
  private until = 10;
  private frame = 0;
  private switchedAt = -Infinity;
  private glideStart = 0;
  private glideMs = GLIDE_MS;
  /** Work already done this frame (by `want`), so the frame's tick spends only what's left. */
  private spent = 0;
  private spentAt = -Infinity;

  constructor(private readonly budget = BUDGET_MS) {}

  /**
   * Asks for this setup at this time, worked out to `until`. The first call works it out at once.
   * `glide` morphs from the old run: only for a jump (a field a step or the AI changed). A live
   * value already glides on its own, and a drag follows the hand, so those show the new run at
   * once: a box on a ramp being tilted sits on the ramp every frame.
   */
  want(setup: Setup, time: number, until: number, glide = true): void {
    this.wanted = setup;
    this.time = Math.max(0, time);
    this.until = until;
    const run = runFor(setup);
    if (!this.shown) {
      run.extend(Math.max(until, this.time));
      this.shown = run;
      this.version++;
      this.check();
      return;
    }
    if (run === this.shown) return this.kick();
    this.pending ??= run;
    this.jump ||= glide;
    const t0 = performance.now();
    const deadline = t0 + this.left(t0);
    if (this.pending === run && run.extend(this.time, deadline)) {
      // Mid-drag the run is all that's moving: work out what's ahead now too, so its dashed path
      // is whole in this frame rather than blinking out and growing back.
      if (this.eager) run.extend(Math.min(120, this.until), deadline);
      this.show(run, this.jump);
    }
    this.note(t0);
    this.kick();
  }

  /** The time on screen moved: the shown run may need working out further. */
  seek(time: number): void {
    this.time = Math.max(0, time);
    if (this.shown && this.shown.end < this.time) this.kick();
  }

  /** True once the shown run is worked out to `until`, so whole-run numbers are final. */
  get settled(): boolean {
    void this.version;
    return Boolean(this.shown && this.shown.end >= Math.min(this.until, 120) - 1e-9 && !this.pending);
  }

  /** Nothing to draw any more (a ghost taken away). */
  clear(): void {
    this.shown = undefined;
    this.whole = undefined;
    this.from = undefined;
    this.pending = undefined;
    this.wanted = undefined;
    this.mix = 1;
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private show(run: Run, glide: boolean): void {
    const now = performance.now();
    const streaming = now - this.switchedAt < 250;
    this.switchedAt = now;
    if (this.pending === run) this.pending = undefined;
    if (!this.pending) this.jump = false;
    if (glide && !reducedMotion() && this.shown) {
      this.from = this.shown;
      this.glideStart = now;
      this.glideMs = streaming ? STREAM_MS : GLIDE_MS;
      this.mix = 0;
    } else if (this.mix >= 1 || !this.from) {
      this.from = undefined;
      this.mix = 1;
    }
    // Otherwise a glide under way carries on, now towards this run.
    this.shown = run;
    this.version++;
    this.check();
  }

  /** Notes the shown run as whole once it's worked out to `until`. */
  private check(): void {
    if (this.shown && this.shown.end >= Math.min(this.until, 120) - 1e-9 && this.whole !== this.shown) this.whole = this.shown;
  }

  private kick(): void {
    if (!this.frame) this.frame = requestAnimationFrame(() => this.tick());
  }

  /** What's left of this frame's budget, ms (a frame is taken as ~14 ms). */
  private left(now: number): number {
    const budget = this.eager ? Math.max(this.budget, EAGER_MS) : this.budget;
    return Math.max(0.4, budget - (now - this.spentAt < 14 ? this.spent : 0));
  }

  private note(t0: number): void {
    const now = performance.now();
    if (now - this.spentAt < 14) this.spent += now - t0;
    else [this.spent, this.spentAt] = [now - t0, t0];
  }

  private tick(): void {
    this.frame = 0;
    const t0 = performance.now();
    const deadline = t0 + this.left(t0);
    let more = false;
    // 1. A new setup: work it out up to the time on screen, then show it.
    if (this.pending) {
      if (this.pending.extend(this.time, deadline)) {
        this.show(this.pending, this.jump);
        const next = this.wanted && runFor(this.wanted);
        if (next && next !== this.shown) this.pending = next;
      }
      more = true;
    }
    // 2. The glide between runs.
    if (this.mix < 1) {
      const k = Math.min(1, (performance.now() - this.glideStart) / this.glideMs);
      this.mix = easeInOut(k);
      if (k >= 1) this.from = undefined;
      else more = true;
    }
    // 3. Idle: the rest of the shown run, for its measurements, path ahead and graph.
    const shown = this.shown;
    const goal = Math.min(120, Math.max(this.until, this.time));
    if (shown && shown.end < goal - 1e-9 && !this.pending && performance.now() < deadline) {
      shown.extend(goal, deadline);
      this.version++;
      this.check();
      more ||= shown.end < goal - 1e-9;
    }
    this.note(t0);
    if (more) this.kick();
  }
}
