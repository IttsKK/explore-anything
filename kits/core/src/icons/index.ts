import NAMES from "./names.json";

/**
 * Explore Anything's offline icons: IconOven's round line icons (MIT, Appic Marketing LLC), the
 * real-world ones only (scripts/icons.mjs picks them). This file is the names and the
 * search the agent uses through list_kits; the drawings load lazily (ui/icons.svelte.ts).
 */

export const ICON_NAMES: readonly string[] = NAMES;
const KNOWN = new Set(ICON_NAMES);

export const isIcon = (name: string): boolean => KNOWN.has(name);

/**
 * Words agents reach for that no icon is named after, and the names that draw them.
 * IconOven has no tags, so this is the search's only help past the names themselves.
 */
const ALSO: Record<string, string[]> = {
  boiler: ["water-heater", "heater", "gas-flame", "radiator"],
  furnace: ["gas-flame", "fire", "heater", "factory-chimney"],
  hot: ["fire", "gas-flame", "thermometer-sun", "sun"],
  heat: ["fire", "gas-flame", "heater", "radiator"],
  cold: ["snowflake", "thermometer-snow", "ice-cubes"],
  cool: ["snowflake", "fan", "cooling-fan"],
  temperature: ["thermometer", "thermostat", "temp-gauge-car"],
  flame: ["fire", "gas-flame"],
  burner: ["gas-flame", "stove-burner"],
  coil: ["coil-spring", "radiator", "tesla-coil"],
  exchanger: ["radiator", "heat-pump"],
  cog: ["gear-pattern", "gear-shift"],
  gear: ["gear-pattern", "gear-stick"],
  motor: ["electric-motor", "engine"],
  electricity: ["bolt", "plug", "power-line", "battery"],
  power: ["bolt", "power-line", "plug", "power-grid"],
  money: ["cash", "coin", "money-bag", "money-bill"],
  person: ["person-standing", "person-walking"],
  people: ["people-queue", "family"],
  house: ["home", "family-home", "cabin-house"],
  water: ["droplet", "faucet", "wave"],
  air: ["wind", "fan", "air-compressor"],
  freezer: ["fridge", "snowflake"],
  fridge: ["fridge", "snowflake"],
  car: ["car", "car-front"],
  lorry: ["truck", "box-truck"],
  bulb: ["led-bulb-eco", "smart-bulb", "lamp"],
  light: ["lamp", "sun", "ceiling-light"],
};

const stem = (w: string) => w.replace(/(ies)$/, "y").replace(/(ches|shes|sses|xes)$/, (m) => m.slice(0, -2)).replace(/([^s])s$/, "$1");
const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stem);

/**
 * Up to `limit` icon names for a few words ("boiler", "water pump"), best first: whole-word
 * matches, then words that start with what was asked, then the helpers in ALSO. Short names
 * (the plain thing) before long ones (a variant of it).
 */
export function findIcons(query: string, limit = 10): string[] {
  const asked = wordsOf(query);
  if (!asked.length) return [];
  const score = new Map<string, number>();
  const add = (name: string, n: number) => KNOWN.has(name) && score.set(name, (score.get(name) ?? 0) + n);
  const whole = asked.join("-");
  if (KNOWN.has(whole)) add(whole, 100);
  for (const name of ICON_NAMES) {
    const words = wordsOf(name);
    let n = 0;
    for (const q of asked) {
      if (words.includes(q)) n += 10;
      else if (q.length >= 3 && words.some((w) => w.startsWith(q))) n += 4;
      else if (q.length >= 4 && words.some((w) => w.includes(q))) n += 1;
    }
    if (n) add(name, n - words.length * 0.5);
  }
  for (const q of asked) (ALSO[q] ?? []).forEach((name, i) => add(name, 6 - i * 0.5));
  return [...score].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0])).slice(0, limit).map(([name]) => name);
}

/** A validation message for an unknown icon name: what to use instead, and how to find more. */
export function unknownIcon(name: string): string {
  const near = findIcons(name.replace(/-/g, " "), 6);
  return `No icon "${name}"${near.length ? `; close: ${near.join(", ")}` : ""}. Search with list_kits({ icons: "${name.replace(/-/g, " ")}" })`;
}

/** Synonym targets, for tests: every one must be a real icon. */
export const ICON_SYNONYMS: Readonly<Record<string, readonly string[]>> = ALSO;
