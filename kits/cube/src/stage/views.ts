import * as THREE from "three";
import { AXES, QUARTER } from "./pieces.ts";

const tilt = (x: number, y: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, 0, "XYZ"));
/** Seen a little from the right and above, so the top, front and right all show. */
export const HOME = tilt(0.5, -0.62);
/** From below, for what's on the bottom. */
const UNDER = tilt(-0.62, -0.5);

/** From the front, over the far corner so the three hidden sides show, or from below. `round`: quarter turns that bring another side to the front. */
export function viewFrom(way: "home" | "back" | "under", round = 0): THREE.Quaternion {
  const view = way === "home" ? HOME.clone() : way === "under" ? UNDER.clone() : tilt(-0.55, 0).multiply(tilt(0, Math.PI - 0.72));
  return round ? view.multiply(new THREE.Quaternion().setFromAxisAngle(AXES[1]!, round * QUARTER)) : view;
}
/** One side (up, right, front, down, left, back) nearly flat on, leaning just enough to still be a cube. */
export function viewOf(side: number): THREE.Quaternion {
  const [tip, lean] = side === 0 ? [1.2, -0.1] : side === 3 ? [-1.2, -0.1] : [0.26, -0.3];
  return tilt(tip, lean + [0, -1, 0, 0, 1, 2][side]! * QUARTER);
}
