/**
 * The photo's own colours. A photo is a picture of the world, not UI (style.md,
 * "Pictures of the world"), so it keeps these daylight colours in dark mode too;
 * only its frame, strip and labels follow the theme. Subjects given a `tone` take
 * the light theme's token for it instead (the scene sits in a light-theme scope).
 *
 * Every colour lives here, as a CSS variable on the photo, so the rest of the kit
 * names colours (`var(--c-grass)`) and never writes them.
 */
export const SCENE = {
  // Daylight sky and far land.
  "sky-top": "#9cc6e8",
  "sky-low": "#e2eef5",
  hills: "#b4cbc6",
  treeline: "#7ea58d",
  "treeline-dark": "#6b937b",
  grass: "#8fbd74",
  "grass-stripe": "#84b268",
  // Street.
  "building-a": "#d9cfc2",
  "building-b": "#c4b7a6",
  "building-c": "#e6dfd5",
  "building-window": "#8a9cb0",
  road: "#7a7e85",
  "road-stripe": "#73777e",
  "road-line": "#ece6d6",
  // Night.
  "night-top": "#101830",
  "night-low": "#2a3456",
  skyline: "#1b2340",
  "skyline-far": "#242d4d",
  "night-window": "#f4c674",
  "night-ground": "#1d2438",
  "night-stripe": "#212a40",
  wire: "#0e1322",
  // Studio and plain.
  paper: "#ddd6cb",
  "paper-low": "#cfc7ba",
  wall: "#cdd5dc",
  "wall-low": "#c2cbd3",
  // Subjects.
  skin: "#e8b793",
  hair: "#3a2c25",
  jacket: "#d4674c",
  trousers: "#34405a",
  shoe: "#262a33",
  foliage: "#4d8a5c",
  "foliage-light": "#68a06c",
  bark: "#7a5a43",
  metal: "#3c4350",
  "metal-light": "#5b6472",
  bulb: "#fff3d6",
  glow: "#ffcf6e",
  petal: "#e5739a",
  "petal-centre": "#f3c444",
  stem: "#4f8a54",
  bird: "#566170",
  beak: "#e8a33c",
  car: "#3f78c0",
  "car-window": "#c9dcec",
  tyre: "#23262d",
  "house-wall": "#efe3d0",
  roof: "#b75f48",
  door: "#6a4a3a",
  "house-window": "#7f98b0",
  bike: "#2c3340",
  "rider-top": "#3f8f86",
} as const;

export type SceneColour = keyof typeof SCENE;

/** The palette as CSS variables, for the photo's style attribute. */
export const paletteStyle = Object.entries(SCENE)
  .map(([name, value]) => `--c-${name}: ${value}`)
  .join("; ");

/** A palette colour, or a subject's tone, as a CSS colour. */
export const paint = (name: SceneColour | `tone-${string}`): string => (name.startsWith("tone-") ? `var(--exa-${name.slice(5)})` : `var(--c-${name})`);
