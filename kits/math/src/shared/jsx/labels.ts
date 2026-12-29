import { reducedMotion } from "@explore/kit-core";
import type JXG from "jsxgraph";
import { clippedLength, distanceTo, overlapArea, rectAt, type Rect } from "@explore/kit-core";
import { choose, CROSSED, gap, LINE_PX } from "./choose.ts";
import { measure, shorten, textOf } from "./fit.ts";
import { pixelLines, toPixels } from "./lines.ts";
import { EDGE, inside, textInside, type XY } from "./place.ts";

type Fn = () => number;
type Size = () => [number, number];
/** A spot for a label, given its measured size: a centre in board units. */
export type Candidate = (size: Size) => [Fn, Fn];

interface Entry {
  text: JXG.Text;
  priority: number;
  /** May be hidden when no spot is clear of everything else. */
  optional: boolean;
  spots: [Fn, Fn][];
  size: Size;
  choice: number;
  /** Where the label is drawn (its centre, before keeping it on the board), gliding included. */
  at: [Fn, Fn];
  /** Gliding from an old spot (board units) to its chosen one, since `start`. */
  glide?: { x: number; y: number; start: number };
  /** The text in full (a fixed one; a computed one is never shortened), what's drawn of it, and what it's known by. */
  full?: string;
  drawn?: string;
  key: string;
  /** Whether it's placed yet: until then it takes its best spot, after that it keeps it unless it must move. */
  placed?: boolean;
  /** Shown only while this holds (e.g. its curve isn't lying exactly under another, named one). */
  when?: () => boolean;
  /** How crowded each spot was at the last settle, to tell which way things are moving. */
  near?: number[];
  /** The spot it last left, and when: it doesn't go straight back (flicking to and fro). */
  left?: { spot: number; at: number };
  /** The widest it may be, in pixels: wider text wraps onto more lines (see `wrap`). */
  width?: () => number;
}

/** How a label glides to a new spot: the timing and ease of everything else that travels (core's Glide). */
const GLIDE_MS = 420;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Breathing room kept between a label and anything else, in pixels. */
const CLEAR = 3;
/** How far round a label counts as its surroundings, when one must move: it goes where there's room. */
const ROOM = 14;
/** For this long after leaving a spot, a label doesn't go back to it. */
const BACK_MS = 1200;
/** What a label sitting on top of a point or another label costs (a line through one: see choose.ts). */
const ON_POINT = 400;
const ON_LABEL = 400;

/**
 * Picks where labels go so they stay clear of curves, lines, points and each
 * other. Each label offers a few candidate spots, best first; when the board is
 * drawn every candidate is scored in pixels and the cheapest kept. After that a
 * label keeps its spot (riding along with what it names) until something runs
 * into it; then it glides to the nearest clear spot (see choose.ts). A label is
 * always kept inside the board, shortened to whole words only if it can't fit.
 */
export class Labels {
  private entries: Entry[] = [];
  readonly curves: { f: (x: number) => number; x0: number; x1: number }[] = [];
  readonly segments: (() => [XY, XY])[] = [];
  private dots: { at: () => XY; r: number }[] = [];
  private bands: (() => Rect[])[] = [];
  readonly polylines: (() => XY[])[] = [];
  private before: (() => void)[] = [];
  private gliding = 0;

  constructor(private readonly board: JXG.Board) {}

  /** A curve y = f(x) to keep labels off. */
  curve(f: (x: number) => number, x0: number, x1: number): void {
    this.curves.push({ f, x0, x1 });
  }
  /** A straight piece (a side, a vector, a tangent's visible part) to keep labels off. */
  segment(ends: () => [XY, XY]): void {
    this.segments.push(ends);
  }
  /** A point (radius in pixels) that a label must never cover. */
  dot(at: () => XY, r = 9): void {
    this.dots.push({ at, r });
  }
  /** Pixel areas to keep clear, such as the axis numbers actually drawn. */
  band(area: () => Rect[]): void {
    this.bands.push(area);
  }
  /** Texts placed by other means (axis numbers, say): labels keep off wherever they're drawn. */
  avoid(texts: () => (JXG.Text | null | undefined)[]): void {
    this.band(() => {
      const frame = this.board.containerObj.getBoundingClientRect();
      return texts().flatMap((t) => {
        const node = t?.rendNode as HTMLElement | undefined;
        if (!node || !node.textContent || node.style.display === "none" || node.style.visibility === "hidden") return [];
        const r = node.getBoundingClientRect();
        return r.width ? [{ l: r.left - frame.left, t: r.top - frame.top, r: r.right - frame.left, b: r.bottom - frame.top }] : [];
      });
    });
  }
  /** Work to do before each settle, such as thinning numbers that no longer fit. */
  prepare(step: () => void): void {
    this.before.push(step);
  }
  /** A polyline (e.g. a sampled circle) to keep labels off. */
  polyline(points: () => XY[]): void {
    this.polylines.push(points);
  }

  /**
   * A label at the best of `candidates` (the first is preferred). Lower `priority` labels choose first.
   */
  text(candidates: Candidate[], content: string | (() => string), attrs: Record<string, unknown>, priority = 1, optional = false): JXG.Text {
    const entry = { choice: 0, priority, optional, full: typeof content === "string" ? content : undefined, key: typeof content === "string" ? content : "" } as Entry;
    entry.text = textInside(
      this.board,
      (size) => {
        entry.size = size;
        entry.spots = candidates.map((c) => c(size));
        const along = (k: 0 | 1) => () => {
          const spot = entry.spots[entry.choice]![k]();
          const g = entry.glide;
          if (!g) return spot;
          const from = k === 0 ? g.x : g.y;
          return from + (spot - from) * ease(Math.min(1, (performance.now() - g.start) / GLIDE_MS));
        };
        entry.at = [along(0), along(1)];
        return entry.at;
      },
      content,
      attrs,
    );
    entry.key ||= textOf(entry.text);
    this.entries.push(entry);
    return entry.text;
  }

  /** Shows a label only while `when` holds (checked each time labels settle). */
  showWhen(text: JXG.Text, when: () => boolean): void {
    const entry = this.entries.find((e) => e.text === text);
    if (entry) entry.when = when;
  }

  /** Wraps a label onto more lines, centred, so it's never wider than `width` pixels (e.g. one cell of a grid). */
  wrap(text: JXG.Text, width: () => number): void {
    const entry = this.entries.find((e) => e.text === text);
    if (entry) entry.width = width;
  }

  /**
   * Chooses every label's spot for the board as it is now: after drawing, after a resize,
   * while values move and once they rest. A label placed before keeps its spot unless
   * something now runs into it (see choose.ts); `moving` while values change. With `glide`, a
   * label that moves slides there; without (a resize, where everything moves at once), it's there.
   */
  settle(glide = false, moving = false): void {
    const smooth = glide && !reducedMotion();
    for (const step of this.before) step();
    const lines = pixelLines(this.board, this);
    const dots = this.dots.map((d) => ({ ...this.px(d.at()), r: d.r }));
    const bands = this.bands.flatMap((b) => b());
    const placed: Rect[] = [];
    const order = [...this.entries].sort((a, b) => a.priority - b.priority);
    // Where the others are now: a label that has to move doesn't land on one that's fine where it is.
    const held = new Map(order.filter((e) => e.placed && e.text.visProp.visible !== false).map((e) => [e, this.drawnAt(e, e.size())]));
    for (const e of order) {
      held.delete(e);
      if (e.when && !e.when()) {
        this.show(e, false);
        continue;
      }
      this.fit(e);
      const [w, h] = e.size();
      const spots = e.spots.map(([x, y], i) => {
        const [cx, cy] = inside(this.board, x(), y(), [w, h]);
        const c = this.px({ x: cx, y: cy });
        const box = rectAt(c.x, c.y, w, h, CLEAR);
        const crossing = lines.reduce((sum, [a, b]) => sum + clippedLength(a.x, a.y, b.x, b.y, box), 0);
        const lined = crossing > 0 ? CROSSED + crossing * LINE_PX : 0;
        let trouble = lined;
        const tight = rectAt(c.x, c.y, w, h);
        for (const d of dots) if (distanceTo(d.x, d.y, tight) < d.r) trouble += ON_POINT;
        const others = i === e.choice ? [] : [...held].map(([o, at]) => rectAt(at.x, at.y, ...o.size()));
        for (const r of [...placed, ...bands, ...others]) if (overlapArea(r, box) > 0) trouble += ON_LABEL + overlapArea(r, box) / 10;
        const around = rectAt(c.x, c.y, w, h, ROOM);
        let near = lines.reduce((sum, [a, b]) => sum + clippedLength(a.x, a.y, b.x, b.y, around), 0);
        for (const r of placed) near += overlapArea(r, around) / 20;
        const clearance = Math.min(Infinity, ...[...placed, ...others].map((r) => gap(r, tight)));
        const back = e.left?.spot === i && performance.now() - e.left.at < BACK_MS;
        return { trouble, lines: lined, near, rising: Math.max(0, near - (e.near?.[i] ?? near)), clearance, back, x: c.x, y: c.y };
      });
      e.near = spots.map((s) => s.near);
      const visible = e.text.visProp.visible !== false;
      const now = e.placed && visible ? this.drawnAt(e, [w, h]) : undefined;
      const best = choose(spots, e.placed && visible ? e.choice : undefined, now, moving);
      if (best !== e.choice && now) e.left = { spot: e.choice, at: performance.now() };
      if (best !== e.choice && smooth && now) e.glide = { x: e.at[0](), y: e.at[1](), start: performance.now() };
      else if (!smooth) e.glide = undefined;
      e.choice = best;
      e.placed = true;
      // A nice-to-have label with nowhere clear to go steps aside rather than collide.
      const hidden = e.optional && spots[best]!.trouble >= CROSSED;
      this.show(e, !hidden);
      if (hidden) continue;
      placed.push(rectAt(spots[best]!.x, spots[best]!.y, w, h));
    }
    if (smooth && this.entries.some((e) => e.glide)) this.animate();
  }

  private show(e: Entry, on: boolean): void {
    if ((e.text.visProp.visible !== false) !== on) e.text.setAttribute({ visible: on });
    // Which spot it took, for the label gate (scripts/labels.mjs) that counts how often labels move.
    (e.text.rendNode as HTMLElement | undefined)?.setAttribute("data-spot", on ? String(e.choice) : "hidden");
  }

  /** Where a label is drawn now, in pixels (mid-glide included). */
  private drawnAt(e: Entry, size: [number, number]): XY {
    const [x, y] = inside(this.board, e.at[0](), e.at[1](), size);
    return this.px({ x, y });
  }

  /**
   * Measures a label again (its text may have changed, or its font finished loading: JSXGraph's
   * own measuring lands a tick later, so a label placed straight after drawing would be placed as
   * if it were 1 × 1 px), shortening a fixed text to whole words if the board is too narrow for it.
   */
  private fit(e: Entry): void {
    const node = e.text.rendNode as HTMLElement | undefined;
    const limit = e.width?.();
    if (node && limit !== undefined) Object.assign(node.style, { whiteSpace: "normal", maxWidth: `${Math.max(1, Math.floor(limit))}px`, textAlign: "center" });
    // Wrapping, the box never grows past its limit: what still sticks out is a word too long for it.
    const wide = () => (node ? (limit !== undefined ? node.scrollWidth : node.offsetWidth) : 0);
    if (node && e.full !== undefined) {
      const room = Math.min(this.board.canvasWidth - 2 * EDGE, limit ?? Infinity);
      const now = node.textContent ?? "";
      if (now !== e.full || wide() > room) {
        const text = shorten(e.full, room, (t) => {
          node.textContent = t;
          return wide();
        });
        node.textContent = text;
        if (text !== (e.drawn ?? e.full)) e.text.setText(text);
        e.drawn = text;
      }
    }
    measure(e.text);
  }

  /** Redraws the board each frame while any label glides, then lets go of the glides. */
  private animate(): void {
    cancelAnimationFrame(this.gliding);
    const tick = () => {
      const now = performance.now();
      const done = this.entries.every((e) => !e.glide || now - e.glide.start >= GLIDE_MS);
      if (done) for (const e of this.entries) e.glide = undefined;
      this.board.update();
      this.gliding = done ? 0 : requestAnimationFrame(tick);
    };
    this.gliding = requestAnimationFrame(tick);
  }

  /** Stops any glide (the board is going away). */
  stop(): void {
    cancelAnimationFrame(this.gliding);
  }

  /** Where each label went, by its text, so a rebuilt board can keep them there. */
  choices(): Map<string, number> {
    return new Map(this.entries.filter((e) => e.placed).map((e) => [e.key, e.choice]));
  }

  /** Starts labels where a board before this one had them; settling then keeps them there unless something now runs into them. */
  seed(choices: Map<string, number>): void {
    for (const e of this.entries) {
      const choice = choices.get(e.key);
      if (choice !== undefined && choice < e.spots.length) {
        e.choice = choice;
        e.placed = true;
      }
    }
  }

  private px(p: XY): XY {
    return toPixels(this.board, p);
  }
}
