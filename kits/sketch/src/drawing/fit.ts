import type { Mat } from "./matrix.ts";

/** Room kept round the frame for labels and overhang, in px. */
export const MARGIN = 16;

export interface Fit {
  /** px per unit. */
  scale: number;
  /** The frame's corners on screen. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Units to px, with the yUp flip. */
  m: Mat;
}

/**
 * Fits the frame inside the box at one uniform scale, centred, inside the margin. Extra
 * space on the long side stays empty rather than stretching anything. `reserve` is px
 * kept free at the bottom (for the note line).
 */
export function fitFrame(frame: readonly [number, number], boxW: number, boxH: number, yUp: boolean, reserve = 0): Fit {
  const [fw, fh] = [Math.max(frame[0], 1e-6), Math.max(frame[1], 1e-6)];
  const availW = Math.max(1, boxW - 2 * MARGIN);
  const availH = Math.max(1, boxH - 2 * MARGIN - reserve);
  const scale = Math.min(availW / fw, availH / fh);
  const width = fw * scale;
  const height = fh * scale;
  const left = (boxW - width) / 2;
  const top = MARGIN + (availH - height) / 2;
  const m: Mat = yUp ? [scale, 0, 0, -scale, left, top + height] : [scale, 0, 0, scale, left, top];
  return { scale, left, top, width, height, m };
}
