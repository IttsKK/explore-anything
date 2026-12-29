import { reducedMotion } from "@explore/kit-core";
import type { Setup } from "./setup.ts";
import type { WorldState } from "./spec.ts";

/** A sentence for screen readers: what's in the world. */
export function describe(s: WorldState, setup: Setup): string {
  const things = s.bodies.map((b) => b.label ?? `${b.shape} ${b.id}`);
  const where = setup.attractors.length ? ` near ${s.attractors.map((a) => a.label ?? "a planet").join(" and ")}` : s.surfaces.length ? ` with ${s.surfaces.map((f) => f.label ?? f.id).join(", ")}` : "";
  return `A physics world at ${s.time.toFixed(2)} s: ${things.join(", ")}${where}.`;
}

const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/** Glides the time value back to 0 over a moment (a drag that edits the start begins at the start). */
export function rewind(from: number, set: (t: number) => void, ms = 320): void {
  if (reducedMotion()) return set(0);
  const start = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - start) / ms);
    set(Math.round(from * (1 - easeInOut(k)) * 1e4) / 1e4);
    if (k < 1) requestAnimationFrame(step);
  };
  step();
}
