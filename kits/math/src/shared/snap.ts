/** Rounds to a step (0 = keep two decimals). */
export function snapTo(v: number, step: number): number {
  if (step > 0) return Math.round(v / step) * step;
  return Math.round(v * 100) / 100;
}
