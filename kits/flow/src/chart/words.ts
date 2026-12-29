import type { Pt } from "./geometry.ts";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WordBox extends Pt {
  key: string;
  w: number;
  h: number;
  /** How far from the token's centre the words keep. */
  r: number;
}

/** Spots round a token, best first: above, below, then the sides and corners. */
const SPOTS: [number, number, number][] = [
  [0, -1, 0],
  [0, 1, 0.6],
  [1, 0, 1.2],
  [-1, 0, 1.2],
  [0.8, -0.8, 1],
  [-0.8, -0.8, 1],
  [0.8, 0.8, 1.4],
  [-0.8, 0.8, 1.4],
];

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Where each token's words sit: the spot round it that covers the fewest node boxes,
 * edge words and other tokens' words, stays in the frame, and (to keep still) is
 * near where they were. Returns the offset of each box's centre from its token.
 */
export function placeWords(boxes: WordBox[], avoid: Rect[], frame: { w: number; h: number }, was: Record<string, Pt> = {}): Record<string, Pt> {
  const out: Record<string, Pt> = {};
  const taken: Rect[] = [];
  for (const b of boxes) {
    let best: { score: number; off: Pt; rect: Rect } | undefined;
    for (const [ux, uy, cost] of SPOTS) {
      const off = { x: ux * (b.r + b.w / 2 + 2), y: uy * (b.r + b.h / 2 + 1) };
      if (ux !== 0 && uy !== 0) off.x = ux * (b.r + b.w / 2) * 0.9;
      const rect = { x: b.x + off.x - b.w / 2, y: b.y + off.y - b.h / 2, w: b.w, h: b.h };
      const area = b.w * b.h;
      let score = cost * 0.25;
      for (const o of avoid) score += (overlap(rect, o) / area) * 6;
      for (const o of taken) score += (overlap(rect, o) / area) * 4;
      const outside = area - overlap(rect, { x: 2, y: 2, w: frame.w - 4, h: frame.h - 4 });
      score += (outside / area) * 12;
      const prev = was[b.key];
      if (prev) score += Math.min(1, Math.hypot(prev.x - off.x, prev.y - off.y) / 40) * 0.5;
      if (!best || score < best.score - 1e-6) best = { score, off, rect };
    }
    out[b.key] = best!.off;
    taken.push(best!.rect);
  }
  return out;
}
