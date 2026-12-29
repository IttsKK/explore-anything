/**
 * Hues: real-world colours for drawings of real things (a red apple, green leaves, skin,
 * copper), beside the tones, which carry meaning. Each has a light and a dark value in
 * theme/colours.css (`--exa-hue-<name>`), and a class `hue-<name>` that sets `--tone`.
 */
export const HUES = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
  "brown",
  "grey",
  "gold",
  "silver",
  "copper",
  "skin-light",
  "skin-mid",
  "skin-deep",
] as const;
export type Hue = (typeof HUES)[number];

export const isHue = (name: unknown): name is Hue => typeof name === "string" && (HUES as readonly string[]).includes(name);

/** The CSS colour of a hue, for code that sets a colour inline rather than by class. */
export const hueColour = (hue: Hue): string => `var(--exa-hue-${hue})`;
