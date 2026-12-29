import { reducedMotion } from "@explore/kit-core";
import { untrack } from "svelte";
import type { Pt } from "./geometry.ts";

/** About how long settling takes (ms): quick enough to keep up, slow enough never to pop. */
const EASE_MS = 70;

/**
 * Offsets that ease toward their targets each frame instead of jumping: where a
 * token's words sit beside it. New keys start where they're told; reduced motion snaps.
 */
export class Follow {
  current: Record<string, Pt> = $state.raw({});
  private target: Record<string, Pt> = {};
  private frame = 0;
  private last = 0;

  set(target: Record<string, Pt>): void {
    this.target = target;
    const now = untrack(() => this.current);
    const next: Record<string, Pt> = {};
    let moving = false;
    for (const [k, v] of Object.entries(target)) {
      const was = now[k];
      next[k] = was && !reducedMotion() ? was : v;
      if (Math.hypot(next[k]!.x - v.x, next[k]!.y - v.y) > 0.2) moving = true;
    }
    const sameKeys = Object.keys(now).length === Object.keys(next).length && Object.keys(next).every((k) => now[k] === next[k]);
    if (!sameKeys) this.current = next;
    if (moving && !this.frame) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.step);
    }
  }

  private step = () => {
    const t = performance.now();
    const k = 1 - Math.exp(-(t - this.last) / EASE_MS);
    this.last = t;
    const next: Record<string, Pt> = {};
    let moving = false;
    for (const [key, v] of Object.entries(this.target)) {
      const c = this.current[key] ?? v;
      const p = { x: c.x + (v.x - c.x) * k, y: c.y + (v.y - c.y) * k };
      if (Math.hypot(p.x - v.x, p.y - v.y) < 0.2) next[key] = v;
      else {
        next[key] = p;
        moving = true;
      }
    }
    this.current = next;
    this.frame = moving ? requestAnimationFrame(this.step) : 0;
  };

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }
}
