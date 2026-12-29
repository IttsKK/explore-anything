import { around, placeLabels, type LabelBox, type Placement, type Rect, type XY } from "@explore/kit-core";
import type { HandleItem, Item, Scene } from "./scene.ts";

/**
 * Where each shape's label goes: inside a closed shape when it fits, else the clearest
 * spot beside it, scored against every outline, handle and word in the drawing. Labels
 * of muted shapes give way first, then later ones; any with no clear spot hide.
 */

export const LABEL_SIZE = 13;
const LABEL_H = 17;
/** A handle's dot, kept clear of words. */
export const HANDLE_R = 7;

export interface LabelSpot extends Placement {
  text: string;
  /** Set inside its shape (so on a solid fill it's drawn in the surface colour). */
  inside: boolean;
  /** The shape it names, for its tone and focus. */
  item: Item | HandleItem;
}

type Measure = (text: string, size: number, bold: boolean) => number;

/**
 * `moving` names shapes whose place follows a lesson value: tokens passing by. Labels don't
 * dodge them (they'd hop every frame); the halo keeps the words readable as they pass.
 * `fading` names shapes that come and go with a lesson value. The ones with no outline (a spark's
 * flash, a glow) only steer: a label picks a spot clear of them, but never moves or hides when one
 * fades in under it. Fading lines and arrows still push labels, as anything drawn does.
 */
export function placeAll(scene: Scene, bounds: Rect, measure: Measure, previous: ReadonlyMap<string, number>, moving: ReadonlySet<string> = new Set(), fading: ReadonlySet<string> = new Set()): Map<string, LabelSpot> {
  const labels: LabelBox[] = [];
  const owners = new Map<string, Item | HandleItem>();
  const insides = new Set<string>();
  const stays = { segments: [] as [XY, XY][], rects: [] as Rect[], dots: [] as (XY & { r: number })[] };
  const passing = { segments: [] as [XY, XY][], rects: [] as Rect[], dots: [] as (XY & { r: number })[] };
  const { dots } = stays;

  const visit = (it: Item) => {
    if (it.style.opacity < 0.05 || moving.has(it.key)) return;
    // A glow, flash or wash that comes and goes (no outline): words may pass over it. A fading line or arrow still means something.
    const { segments, rects, dots } = fading.has(it.key) && it.style.line === "none" ? passing : stays;
    if (it.type === "shape") {
      for (const poly of it.o.trace) {
        const step = Math.max(1, Math.floor(poly.length / 48));
        for (let i = step; i < poly.length; i += step) segments.push([poly[i - step]!, poly[i]!]);
        if ((poly.length - 1) % step) segments.push([poly[poly.length - 1 - ((poly.length - 1) % step)]!, poly.at(-1)!]);
      }
      if (it.o.small) dots.push({ x: (it.o.box.l + it.o.box.r) / 2, y: (it.o.box.t + it.o.box.b) / 2, r: (it.o.box.r - it.o.box.l) / 2 + 2 });
    } else if (it.type === "text") rects.push(it.box);
    else if (it.type === "grid") rects.push(it.g.box);
  };
  for (const it of scene.items) visit(it);
  for (const h of scene.handles) {
    dots.push({ x: h.x, y: h.y, r: HANDLE_R + 3 });
    h.children.forEach(visit);
  }

  const add = (it: Item | HandleItem, spots: XY[], w: number) => {
    const muted = it.style.tone === "muted";
    owners.set(it.key, it);
    labels.push({ id: it.key, w, h: LABEL_H, spots, priority: it.style.focus ? 0 : (muted ? 50 : 1) + it.order / 100, optional: true });
  };

  const all: Item[] = [...scene.items, ...scene.handles.flatMap((h) => h.children)];
  for (const it of all) {
    if (!it.label || it.style.opacity < 0.05) continue;
    const w = measure(it.label, LABEL_SIZE, true) + 2;
    if (it.type === "shape") {
      if (!it.o.d) continue;
      const spots = it.o.ends ? beside(it.o.ends, it.o.trace[0]!, w) : inside(it.o.box, it.o.closed, w, it.o.small);
      if (!it.o.ends && fitsInside(it.o.box, it.o.closed, w)) insides.add(it.key);
      add(it, spots, w);
    } else if (it.type === "grid") add(it, around(it.g.box, w, LABEL_H, 8), w);
    else if (it.type === "group" && it.box) add(it, around(it.box, w, LABEL_H, 6), w);
  }
  for (const h of scene.handles) {
    if (!h.label) continue;
    const w = measure(h.label, LABEL_SIZE, true) + 2;
    // Round the dot and whatever it carries.
    const boxes = [{ l: h.x - HANDLE_R, t: h.y - HANDLE_R, r: h.x + HANDLE_R, b: h.y + HANDLE_R }, ...h.children.flatMap((c) => (c.type === "shape" && c.o.d ? [c.o.box] : c.type === "text" ? [c.box] : []))];
    const box = { l: Math.min(...boxes.map((b) => b.l)), t: Math.min(...boxes.map((b) => b.t)), r: Math.max(...boxes.map((b) => b.r)), b: Math.max(...boxes.map((b) => b.b)) };
    add(h, around(box, w, LABEL_H, 7), w);
  }

  const placed = placeLabels(labels, { ...stays, bounds, passing }, { previous });
  const out = new Map<string, LabelSpot>();
  for (const [key, p] of placed) out.set(key, { ...p, text: owners.get(key)!.label!, inside: p.spot === 0 && insides.has(key), item: owners.get(key)! });
  return out;
}

/** Inside first, when the label fits with room to spare; then all round. */
function inside(box: Rect, closed: boolean, w: number, small: boolean): XY[] {
  const spots = around(box, w, LABEL_H, small ? 5 : 6);
  return fitsInside(box, closed, w) ? [{ x: (box.l + box.r) / 2, y: (box.t + box.b) / 2 }, ...spots] : spots;
}

const fitsInside = (box: Rect, closed: boolean, w: number) => closed && box.r - box.l > w + 14 && box.b - box.t > LABEL_H + 10;

/** Beside a line: either side of its middle, then near each end. */
function beside([a, b]: [XY, XY], trace: XY[], w: number): XY[] {
  const mid = trace[Math.floor(trace.length / 2)] ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  // How far out the label's centre must sit for its box to clear the line.
  const off = Math.abs(n.x) * (w / 2) + Math.abs(n.y) * (LABEL_H / 2) + 6;
  const at = (p: XY, k: number) => ({ x: p.x + n.x * off * k, y: p.y + n.y * off * k });
  const q1 = trace[Math.floor(trace.length / 4)] ?? a;
  const q3 = trace[Math.floor((trace.length * 3) / 4)] ?? b;
  return [at(mid, -1), at(mid, 1), at(q3, -1), at(q1, -1), at(q3, 1), at(q1, 1), at(mid, -2), at(mid, 2)];
}
