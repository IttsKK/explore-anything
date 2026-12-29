import { reducedMotion } from "@explore/kit-core";
import { untrack } from "svelte";

const EASE_MS = 140;

/**
 * The time the axis shows. It grows at once when the exchange outgrows it, and
 * eases back in only once the exchange is under half of it: so a changing delay
 * tilts the arrows rather than rescaling them away.
 */
export class Zoom {
  span = $state(-1);
  private goal = 0;
  private frame = 0;
  private last = 0;

  set(target: number): void {
    const now = untrack(() => this.span);
    if (now < 0 || target >= now || reducedMotion()) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.goal = target;
      this.span = target;
      return;
    }
    if (target >= now * 0.5 && this.goal >= now) return;
    this.goal = target;
    if (!this.frame) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.step);
    }
  }

  private step = () => {
    const t = performance.now();
    const k = 1 - Math.exp(-(t - this.last) / EASE_MS);
    this.last = t;
    const next = this.span + (this.goal - this.span) * k;
    const done = Math.abs(next - this.goal) < Math.max(0.01, this.goal * 0.002);
    this.span = done ? this.goal : next;
    this.frame = done ? 0 : requestAnimationFrame(this.step);
  };

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }
}
