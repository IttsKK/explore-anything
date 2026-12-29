/**
 * Colour on the cold → hot scale, from the theme's four temperature tokens (--exa-cold,
 * --exa-cool, --exa-warm, --exa-hot), so it looks right in light and dark. `h` runs 0
 * (cold) to 1 (hot) and is clamped; between two tokens the colour mixes in OKLab, so the
 * middle of the scale reads as a quiet, neither-nor tone rather than a third hue.
 */
export const HEAT_TOKENS = ["cold", "cool", "warm", "hot"] as const;

export function heatColour(h: number): string {
  if (!Number.isFinite(h)) return "var(--exa-muted)";
  const t = Math.max(0, Math.min(1, h)) * (HEAT_TOKENS.length - 1);
  const i = Math.min(HEAT_TOKENS.length - 2, Math.floor(t));
  const k = t - i;
  const [a, b] = [HEAT_TOKENS[i]!, HEAT_TOKENS[i + 1]!];
  if (k < 0.005) return `var(--exa-${a})`;
  if (k > 0.995) return `var(--exa-${b})`;
  return `color-mix(in oklab, var(--exa-${b}) ${(k * 100).toFixed(1)}%, var(--exa-${a}))`;
}
