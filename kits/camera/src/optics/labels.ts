import { around, placeLabels, type LabelBox, type Obstacles, type Placement, type Rect, type XY } from "@explore/kit-core";

/**
 * The diagram's words, placed so they keep off rays, handles and each other
 * (placeLabels from kit-core). Widths are estimated from the text: no DOM reads
 * in the frame loop.
 */
export interface Word {
  id: string;
  text: string;
  /** What the word belongs to: a box to sit around, or a point to sit by. */
  near: Rect;
  size: number;
  priority: number;
  optional?: boolean;
  /** Spots to try first, before the eight around `near`. */
  first?: XY[];
}

export const textWidth = (text: string, size: number): number => text.length * size * 0.56 + 4;

export function placeWords(words: Word[], obstacles: Obstacles, previous: Map<string, number>): Map<string, Placement & { w: number }> {
  const boxes: LabelBox[] = words.map((w) => {
    const tw = textWidth(w.text, w.size);
    const th = w.size + 4;
    return { id: w.id, w: tw, h: th, priority: w.priority, optional: w.optional, spots: [...(w.first ?? []), ...around(w.near, tw, th, 5)] };
  });
  const out = placeLabels(boxes, obstacles, { previous });
  const sized = new Map<string, Placement & { w: number }>();
  for (const b of boxes) {
    const p = out.get(b.id);
    if (!p) continue;
    previous.set(b.id, p.spot);
    sized.set(b.id, { ...p, w: b.w });
  }
  return sized;
}
