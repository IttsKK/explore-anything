/**
 * The one place sketch writes a colour that isn't a theme token: a lesson's own exact
 * screen colour ([r, g, b], 0–255), for lessons where colour itself is the subject.
 * Clamped and rounded; undefined when a number isn't finite, so the part keeps its tone.
 */
export function rgbColour(rgb: readonly number[] | undefined): string | undefined {
  if (!rgb || rgb.length !== 3 || !rgb.every(Number.isFinite)) return undefined;
  const [r, g, b] = rgb.map((n) => Math.round(Math.max(0, Math.min(255, n))));
  return `rgb(${r} ${g} ${b})`;
}
