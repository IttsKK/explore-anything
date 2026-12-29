import type { Rect } from "@explore/kit-core";
import { partsOfKey } from "./numbers.ts";
import type { HandleItem, Item, Scene } from "./scene.ts";

/**
 * Parts of a drawing the learner can open for more: each names the shapes it covers, and
 * the view makes the area round them a tap target. Pure: the view hands in the scene.
 */

export interface Detail {
  title: string;
  text: string;
  parts: string[];
}

export interface Hotspot {
  /** Which detail, by its place in the list. */
  index: number;
  /** The tap target: the part's box, padded to a finger's size. */
  box: Rect;
  /** The part itself, unpadded: what a card about it keeps clear of. */
  part: Rect;
}

/** Smallest tap target each way, in px (the theme's --exa-hit on a desktop). */
export const MIN_HIT = 24;

/** Where a drawn piece is on screen, shown or not, or nothing when it has no size. */
function boxOf(it: Item | HandleItem): Rect | undefined {
  if (!("type" in it)) return { l: it.x - 8, t: it.y - 8, r: it.x + 8, b: it.y + 8 };
  if (it.type === "shape") return it.o.d ? it.o.box : undefined;
  if (it.type === "text") return it.box;
  if (it.type === "grid") return it.g.box;
  return it.box;
}

const union = (a: Rect | undefined, b: Rect): Rect => (a ? { l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) } : b);

/** Grows a box to at least `min` px each way, about its middle, plus a little breathing room. */
function padded(b: Rect, min: number, pad = 4): Rect {
  const w = b.r - b.l;
  const h = b.b - b.t;
  const px = Math.max(pad, (min - w) / 2);
  const py = Math.max(pad, (min - h) / 2);
  return { l: b.l - px, t: b.t - py, r: b.r + px, b: b.b + py };
}

/**
 * One tap target per detail: the box round every piece it names (a group's id covers its
 * parts). A piece that's hidden right now still counts, so a bar that fades in and out
 * doesn't make the target jump; a part with nothing showing at all has no target.
 * Largest first, so a small part inside a big one is drawn on top and still gets the tap.
 */
export function hotspots(details: readonly Detail[], scene: Scene, min = MIN_HIT): Hotspot[] {
  const pieces = [...scene.items, ...scene.handles, ...scene.handles.flatMap((h) => h.children)];
  const out: Hotspot[] = [];
  details.forEach((d, index) => {
    const want = new Set(d.parts);
    let box: Rect | undefined;
    let showing = false;
    for (const it of pieces) {
      const ids = (partsOfKey(it.key) ?? "").split(" ");
      if (!ids.some((id) => want.has(id))) continue;
      const b = boxOf(it);
      if (!b || ![b.l, b.t, b.r, b.b].every(Number.isFinite)) continue;
      box = union(box, b);
      if (it.style.opacity > 0.02) showing = true;
    }
    if (box && showing) out.push({ index, box: padded(box, min), part: box });
  });
  const area = (b: Rect) => (b.r - b.l) * (b.b - b.t);
  return out.sort((a, b) => area(b.box) - area(a.box));
}

/** The ids to light up: the step's focus, plus the parts of the detail open or pointed at. */
export function litParts(focus: readonly string[], details: readonly Detail[], ...indexes: number[]): Set<string> {
  const out = new Set(focus);
  for (const i of indexes) for (const id of details[i]?.parts ?? []) out.add(id);
  return out;
}

type Measure = (text: string, size: number, bold: boolean) => number;

/** Px the roomy layout needs under the drawing at width w: rows of buttons, then room for the longest words. */
export function roomyHeight(details: readonly Detail[], w: number, measure: Measure): number {
  if (!details.length) return 0;
  const inner = Math.max(1, w - 32);
  let rows = 1;
  let x = 0;
  for (const d of details) {
    const chip = measure(d.title, 12, false) + 24;
    if (x > 0 && x + chip > inner) {
      rows++;
      x = 0;
    }
    x += chip + 6;
  }
  const textW = Math.min(560, inner);
  const lines = Math.max(...details.map((d) => Math.ceil(((measure(`${d.title}. ${d.text}`, 13, false) * 1.06) / textW) + 0.15)));
  return 10 + rows * 26 + (rows - 1) * 6 + 8 + lines * 18;
}

/** Px the compact layout keeps: one scrolling row of buttons; the open part's words float over the drawing. */
export const COMPACT_HEIGHT = 36;

/** Compact when the roomy words would leave the drawing less than ~55% of the box (a phone, a short panel). */
export function isCompact(boxH: number, note: number, roomy: number): boolean {
  return boxH - note - roomy < Math.max(140, 0.55 * boxH);
}

/** Where the open part's words float in the compact layout: a box in px, clear of the part when there's room. */
export interface FloatSpot {
  left: number;
  width: number;
  /** Which edge is pinned, and where it sits from the area's top: a card above a part grows up from it. */
  edge: "top" | "bottom";
  y: number;
  /** Most px the card may take; past it the words scroll. */
  maxHeight: number;
  /** The words need more than maxHeight: they scroll, and fade at the bottom edge. */
  scrolls: boolean;
}

/** The card's padding, close button and gaps round its words, in px (as the view's .float styles). */
const FLOAT_PAD_X = 12 + 8 + 22 + 8;
const FLOAT_PAD_Y = 20;
const FLOAT_LINE = 18;
/** Narrowest a card beside a part may be, and the room kept between card, part and edges. */
const FLOAT_MIN_W = 150;
const FLOAT_GAP = 6;
const FLOAT_EDGE = 12;
const FLOAT_MAX_W = 560;

/** Px the card's words need at a width. */
export function floatHeight(text: string, width: number, measure: Measure): number {
  const lines = Math.max(1, Math.ceil((measure(text, 13, false) * 1.1) / Math.max(1, width - FLOAT_PAD_X) + 0.2));
  return FLOAT_PAD_Y + lines * FLOAT_LINE + 2;
}

/**
 * Picks the card's spot over a drawing `area` (px, from 0,0) so the open `part` stays in view:
 * above or below it at full width, else beside it, whichever fits the words. A short drawing
 * (a phone) may let the card below a part reach `under` px further down, over the row of names
 * and the note. When nothing fits, the spot with the most room, the words scrolling. With no
 * part, the top. Pure.
 */
export function floatSpot(area: { w: number; h: number; under?: number }, part: Rect | undefined, text: string, measure: Measure): FloatSpot {
  const fullW = Math.min(FLOAT_MAX_W, Math.max(1, area.w - 2 * FLOAT_EDGE));
  const fullL = (area.w - fullW) / 2;
  const top = FLOAT_GAP;
  const bottom = area.h - FLOAT_GAP;
  // Words that scroll stop on a whole line; the view fades its foot until they're scrolled to the end.
  const done = (s: Omit<FloatSpot, "scrolls">, need: number): FloatSpot => {
    if (need <= s.maxHeight + 1) return { ...s, scrolls: false };
    const lines = Math.max(1, Math.floor((s.maxHeight - FLOAT_PAD_Y) / FLOAT_LINE));
    return { ...s, maxHeight: FLOAT_PAD_Y + lines * FLOAT_LINE, scrolls: true };
  };
  if (!part) {
    const maxHeight = Math.max(FLOAT_LINE + FLOAT_PAD_Y, bottom - top);
    return done({ left: fullL, width: fullW, edge: "top", y: top, maxHeight }, floatHeight(text, fullW, measure));
  }
  type Spot = Omit<FloatSpot, "scrolls"> & { need: number; rank: number };
  const spots: Spot[] = [];
  const add = (rank: number, left: number, width: number, t: number, b: number, anchorBottom: boolean) => {
    if (width < (rank === 1 ? FLOAT_MIN_W : 1) || b - t < FLOAT_LINE + FLOAT_PAD_Y) return;
    spots.push({ left, width, edge: anchorBottom ? "bottom" : "top", y: anchorBottom ? b : t, maxHeight: b - t, need: floatHeight(text, width, measure), rank });
  };
  // Full width over the drawing reads best; then beside the part; then below it, over the names.
  add(0, fullL, fullW, top, part.t - FLOAT_GAP, true);
  add(0, fullL, fullW, part.b + FLOAT_GAP, bottom, false);
  const leftW = Math.min(FLOAT_MAX_W, part.l - FLOAT_GAP - FLOAT_EDGE);
  add(1, FLOAT_EDGE, leftW, top, bottom, false);
  const rightW = Math.min(FLOAT_MAX_W, area.w - FLOAT_EDGE - part.r - FLOAT_GAP);
  add(1, area.w - FLOAT_EDGE - rightW, rightW, top, bottom, false);
  if (area.under) add(2, fullL, fullW, part.b + FLOAT_GAP, bottom + area.under, false);
  const fits = spots.filter((s) => s.need <= s.maxHeight);
  const best = fits.length
    ? fits.sort((a, b) => a.rank - b.rank || b.width - a.width)[0]!
    : spots.sort((a, b) => b.maxHeight / b.need - a.maxHeight / a.need)[0];
  if (best) return done(best, best.need);
  // No room clear of the part at all: the half of the drawing it covers least.
  const low = (part.t + part.b) / 2 > area.h / 2;
  const maxHeight = Math.max(FLOAT_LINE + FLOAT_PAD_Y, area.h / 2 - FLOAT_GAP);
  return done({ left: fullL, width: fullW, edge: low ? "top" : "bottom", y: low ? top : bottom, maxHeight }, floatHeight(text, fullW, measure));
}
