import { lessons, sources, type LessonKind } from "../script.ts";

/**
 * The studio's front page: a few finished lessons that show what Explore Anything does best, each
 * with the one thing to try first. Everything else is in the library.
 */
export const SHOWCASE: { name: string; try: string }[] = [
  { name: "wing-lift", try: "Tilt the wing past 16° and watch the air let go of the top." },
  { name: "gpu-parallel", try: "Race one CPU core against 96 GPU lanes, then change the lanes." },
  { name: "four-stroke", try: "Drag the crank through two turns: piston, valves and spark follow." },
  { name: "colour-palette", try: "Pick a hue and a scheme, then push text contrast past 4.5 : 1." },
  { name: "bike-pump", try: "Pump the tire and find where in the stroke the valve opens." },
];

export const isShowcase = (name: string) => SHOWCASE.some((s) => s.name === name);

/** A lesson replayed in an embedded window, all steps written at once. */
export function lessonPage(name: string, theme: string): string {
  const concept = lessons[name]?.fresh?.concept ? `&concept=${sources[name]?.kit ?? ""}` : "";
  return `/?view=demo&lesson=${encodeURIComponent(name)}&auto=1&pace=0&panel=0&embed${concept}&theme=${theme}`;
}

export const KIND_LABEL: Record<LessonKind, string> = { example: "Example", figure: "Figures", prototype: "Prototype", trial: "Question asked" };

/** The kit a lesson belongs to: where it's filed, else the kit its components come from. */
export function kitOf(name: string): string | undefined {
  const src = sources[name];
  if (src?.kit) return src.kit;
  const used = JSON.stringify(lessons[name] ?? {}).match(/"type":"([a-z]+)\./);
  return used?.[1];
}
