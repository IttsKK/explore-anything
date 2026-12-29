/**
 * Which spot a label takes, given what each candidate spot would run into. Pure, so
 * the rules that keep labels calm are tested on their own (kits/math/test/labels.test.ts).
 *
 * - Placed for the first time, a label takes its cheapest spot, earlier spots winning ties.
 * - After that it keeps its spot unless something runs into it there (more than a line
 *   grazing a corner): a label that's fine never moves. While values are moving, only a
 *   label or point running into it moves it: a line sweeping through passes under its halo
 *   (chasing every line would have it hopping the whole drag), and it steps clear of the
 *   line once things rest.
 * - When it must move, it takes a clear spot near where it is, not its favourite one on the
 *   far side, so it glides a short way rather than leaping across the drawing; one with room
 *   around it, and not one something is heading for (a line sweeping across would only chase
 *   it on: it goes behind the line instead), so the next nudge doesn't move it again; and
 *   only if that's clearly better, so it doesn't flick back and forth on a borderline.
 * - It only moves to a cleaner kind of spot: from on top of a label or point to one only
 *   lines cross, or from either to one that fits. Where nothing fits (a cramped drawing),
 *   swapping one crossed spot for another would have it hopping at every value: it stays.
 */

export interface Spot {
  /** What the spot runs into: 0 when clear (see the costs in labels.ts). */
  trouble: number;
  /** The part of `trouble` that's lines running through it (not labels or points). */
  lines?: number;
  /** How crowded it is just around (lines and labels a few pixels off): a spot with room stays clear longer. */
  near?: number;
  /** How much more crowded it got since the last look: something is heading its way. */
  rising?: number;
  /** How far it is from the nearest other label, in pixels: the further, the longer it stays clear. */
  clearance?: number;
  /** The spot it left a moment ago: going straight back would be flicking to and fro. */
  back?: boolean;
  /** Its centre in pixels, where the label would be drawn. */
  x: number;
  y: number;
}

/** A nudge towards each label's preferred (earlier) spots when others are about as good. */
export const PREFERENCE = 6;
/** Any line through a label costs this much, plus LINE_PX for each pixel of it. */
export const CROSSED = 80;
export const LINE_PX = 2;
/** A label stays put while lines only graze it: up to this many pixels of line through its padded box. */
const GRAZE_PX = 8;
const KEEP = CROSSED + GRAZE_PX * LINE_PX;
/** Moving costs this much per pixel travelled, so the nearest good spot wins. */
const MOVE_PX = 0.6;
/** How much a spot that's getting more crowded is avoided, per pixel of line closing in. */
const RISING = 3;
/** How much a spot far from other labels is preferred, per pixel (up to CLEARANCE_CAP). */
const CLEARANCE = 0.9;
const CLEARANCE_CAP = 160;
/** What going straight back to the spot it just left costs. */
const BACK = 120;
/** A move must win by at least this much, so a label doesn't flick back and forth on a borderline. */
const SWITCH = 24;

const cost = (s: Spot, i: number) => s.trouble + i * PREFERENCE;

/** What kind of spot it is: 0 fits (at most a graze), 1 only lines cross it, 2 it covers a label or point. */
export const kind = (trouble: number, lines = 0): 0 | 1 | 2 => (trouble <= KEEP ? 0 : trouble - lines > 0 ? 2 : 1);

/**
 * The spot to take: `current` is the one it has (undefined the first time), `from` where it's
 * drawn now; `moving` while values are changing.
 */
export function choose(spots: Spot[], current?: number, from?: { x: number; y: number }, moving = false): number {
  if (!spots.length) return 0;
  if (current === undefined || current >= spots.length || !from) {
    let best = 0;
    spots.forEach((s, i) => {
      if (cost(s, i) < cost(spots[best]!, best)) best = i;
    });
    return best;
  }
  const here = spots[current]!.trouble;
  if (here <= KEEP || (moving && here - (spots[current]!.lines ?? 0) <= 0)) return current;
  // Moving: the least trouble, then room around it and distance travelled; a hair of preference breaks ties.
  const score = (s: Spot, i: number) => s.trouble + (s.near ?? 0) + RISING * (s.rising ?? 0) - CLEARANCE * Math.min(s.clearance ?? 0, CLEARANCE_CAP) + MOVE_PX * Math.hypot(s.x - from.x, s.y - from.y) + (s.back ? BACK : 0) + i * 0.01;
  const was = kind(here, spots[current]!.lines);
  let best = current;
  spots.forEach((s, i) => {
    // Straight back to the spot it just left only if that now fits: otherwise it's flicking to and fro.
    if (s.back && kind(s.trouble, s.lines) > 0) return;
    if (kind(s.trouble, s.lines) < was && (best === current || score(s, i) < score(spots[best]!, best))) best = i;
  });
  return best !== current && score(spots[best]!, best) + SWITCH < here ? best : current;
}

/** The gap between two boxes, in pixels (0 when they touch or overlap). */
export function gap(a: { l: number; t: number; r: number; b: number }, b: { l: number; t: number; r: number; b: number }): number {
  return Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));
}
