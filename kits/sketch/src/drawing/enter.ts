import { BEAT } from "@explore/kit-core";
import type { HandleItem, Item } from "./scene.ts";

/**
 * When each part draws in. On first appearance the drawing builds in layers, so the AI
 * never choreographs: the frame (grids, muted and dashed guides), then outlines in list
 * order with their fills after, then points and handles, then accent parts, then words.
 * Parts that arrive later wait for the moving parts to land, then come in one by one.
 */

const STAGGER = 40;
const LATER = 400;

export function firstDelay(it: Item | HandleItem, index: number): number {
  const lag = Math.min(index, 12) * STAGGER;
  if (!("type" in it)) return BEAT.point + lag / 2;
  if (it.type === "text") return BEAT.label;
  if (it.type === "grid" || it.style.tone === "muted" || it.style.line === "dashed") return BEAT.frame + lag / 2;
  if (it.type === "shape" && it.o.small) return BEAT.point + lag / 2;
  if (it.style.tone === "accent") return BEAT.derived + lag / 2;
  return BEAT.stroke + lag;
}

export const laterDelay = (arrival: number) => LATER + Math.min(arrival, 12) * STAGGER;

/** How long an outline takes to draw: short strokes quickly, long ones a little longer. */
export function drawTime(box: { l: number; t: number; r: number; b: number }): number {
  const size = box.r - box.l + (box.b - box.t);
  return Math.round(Math.min(900, Math.max(380, size * 1.6)));
}
