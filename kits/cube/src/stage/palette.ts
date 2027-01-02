/**
 * The colours of the real thing: a cube's plastic, and light on it. They stay the same in light and
 * dark, as a cube does, so they aren't theme tokens.
 */
import type { Face } from "../model/cube.ts";

/** Toy-like tile colours: warm white, and red and orange kept well apart. */
export const TILE: Record<Face | "?", string> = { U: "#f7f4ec", R: "#d4313b", F: "#2f9e58", D: "#ffd02e", L: "#ff8a1f", B: "#2563d8", "?": "#9aa0ab" };
export const PLASTIC = "#23252b";
export const LIGHT = { key: "#fff8ef", fill: "#f4f6ff", sky: "#ffffff", ground: "#d9dbe2" };
export const ARROW = { edge: "#16181d", fill: "#ffffff" };
/** Words on the ground beside the cube: reads on a light window and a dark one. */
export const GROUND = "#7d828c";
export const SHADOW = ["rgba(15,18,28,.34)", "rgba(15,18,28,.17)", "rgba(15,18,28,0)"] as const;
/** Over a camera picture, whatever is in it: white lines with a dark edge, green for a side that's been read. */
export const OVER_VIDEO = "--dark: #15161a; --edge: rgba(10, 12, 18, 0.3); --shade: rgba(10, 12, 18, 0.55); --clear: #ffffff; --got: #3ddc84";
export const RIM = "rgba(0, 0, 0, 0.14)";
