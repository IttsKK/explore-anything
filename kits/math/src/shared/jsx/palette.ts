/**
 * JSXGraph takes plain colour strings, not CSS variables, so the theme's tokens
 * are read from the page and handed over. Re-read when the theme changes.
 */
export interface Palette {
  ink: string;
  accent: string;
  /** The second, neutral accent: the other kind beside accent. */
  "accent-2": string;
  muted: string;
  axis: string;
  grid: string;
  surface: string;
  raised: string;
  ok: string;
  warn: string;
  stroke: number;
  stroke2: number;
  stroke1: number;
}

export function readPalette(el: Element): Palette {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const px = (name: string, fallback: number) => Number.parseFloat(v(name, "")) || fallback;
  return {
    ink: v("--exa-ink", "#1d2027"),
    accent: v("--exa-accent", "#3b6cf6"),
    "accent-2": v("--exa-accent-2", "#843b78"),
    muted: v("--exa-muted", "#6c727e"),
    axis: v("--exa-axis", "#b4b9c2"),
    grid: v("--exa-grid", "#e4e6ea"),
    surface: v("--exa-surface", "#ffffff"),
    raised: v("--exa-raised", "#ffffff"),
    ok: v("--exa-ok", "#18a058"),
    warn: v("--exa-warn", "#e07a2e"),
    stroke: px("--exa-stroke", 2.75),
    stroke2: px("--exa-stroke-2", 2),
    stroke1: px("--exa-stroke-1", 1.25),
  };
}

export type ToneName = "ink" | "accent" | "accent-2" | "muted" | "ok" | "warn";

export const toneColor = (p: Palette, tone: ToneName | undefined): string => (tone && tone !== "ink" ? p[tone] : p.ink);
