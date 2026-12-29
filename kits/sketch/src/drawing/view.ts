import type { ComponentContext, Point, Rect } from "@explore/kit-core";
import { dragTo, nudge, summary, addressing, cellUnder, type Freedom, type Moved } from "./drag.ts";
import { band } from "./gridDraw.ts";
import { colNumber, rowNumber, wholeShown } from "./grid.ts";
import type { GridShape, HandleShape, ShapeIn } from "./kinds.ts";
import type { XY } from "./matrix.ts";
import type { PathTarget } from "./morph.svelte.ts";
import { walkShapes } from "./numbers.ts";
import type { GridItem } from "./scene.ts";
import type { DrawingState } from "./spec.ts";

/** The view's glue: what it publishes, which paths morph, grid bands and handle drags. */

/** Paths whose points a step set (none follows a value): these morph when a step reshapes them. */
export function pathTargets(shapes: ShapeIn[], isLive: (path: string) => boolean): Map<string, PathTarget> {
  const out = new Map<string, PathTarget>();
  walkShapes(shapes, (s, key) => {
    if (s.kind !== "path") return;
    if (s.points.some((_, i) => isLive(`${key}.points.${i}.0`) || isLive(`${key}.points.${i}.1`))) return;
    out.set(key, { points: s.points.map(([x, y]) => ({ x, y })), smooth: Boolean(s.smooth), closed: Boolean(s.closed) });
  });
  return out;
}

/** Small shapes whose place follows a lesson value (blood cells, packets): labels don't dodge them. */
export function movingKeys(shapes: ShapeIn[], isLive: (path: string) => boolean): Set<string> {
  const out = new Set<string>();
  walkShapes(shapes, (s, key) => {
    if (s.kind === "circle" && (isLive(`${key}.x`) || isLive(`${key}.y`))) out.add(key);
  });
  return out;
}

/**
 * Shapes that come and go with a lesson value: their own opacity or a group's follows it (a spark's
 * flash, an arrow that fades in). Words aren't among them: a label never settles on another word.
 * See placeAll for which of them labels let pass.
 */
export function fadingKeys(shapes: ShapeIn[], isLive: (path: string) => boolean): Set<string> {
  const fading = new Set<string>();
  const out = new Set<string>();
  walkShapes(shapes, (s, key) => {
    const i = key.lastIndexOf(".children.");
    if (!isLive(`${key}.opacity`) && !(i > 0 && fading.has(key.slice(0, i)))) return;
    fading.add(key);
    if (s.kind !== "text") out.add(key);
  });
  return out;
}

const gridOf = (shapes: ShapeIn[], id: string | undefined) => shapes.find((g): g is GridShape => g.kind === "grid" && g.id === id);

/** Checkable values: handles' places, and how many cells each grid has done. */
export function published(s: DrawingState): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const sh of s.shapes) {
    if (!sh.id) continue;
    if (sh.kind === "handle") {
      if (sh.around) out[`shapes.${sh.id}.angle`] = sh.angle ?? 0;
      else {
        out[`shapes.${sh.id}.x`] = sh.x ?? 0;
        out[`shapes.${sh.id}.y`] = sh.y ?? 0;
      }
      if (typeof sh.snap === "string") {
        const g = gridOf(s.shapes, sh.snap);
        const at = g && cellUnder(g, s.yUp, { x: sh.x ?? 0, y: sh.y ?? 0 });
        out[`shapes.${sh.id}.row`] = g && at ? rowNumber(addressing(g), at.r) : null;
        out[`shapes.${sh.id}.col`] = g && at ? colNumber(addressing(g), at.c) : null;
      }
    } else if (sh.kind === "grid" && sh.shown !== undefined) out[`shapes.${sh.id}.shown`] = wholeShown(sh.shown, sh.rows * sh.cols) ?? 0;
  }
  return out;
}

/** The focus bands of a grid, where the band glide has them now. */
export function bandsFor(it: GridItem, shapes: ShapeIn[], at: Record<string, number>): Rect[] {
  const i = shapes.findIndex((g) => g.kind === "grid" && `shapes.${g.id ?? shapes.indexOf(g)}` === it.key);
  const g = shapes[i];
  if (!g || g.kind !== "grid") return [];
  const out: Rect[] = [];
  for (const k of ["row", "col"] as const) {
    const n = at[`${g.id ?? i}.${k}`];
    const max = k === "row" ? g.rows : g.cols;
    if (g[k] === undefined || n === undefined) continue;
    if (n >= 0.5 && n <= max + 0.5) out.push(band(it.g, k, Math.max(1, Math.min(max, n))));
  }
  return out;
}

/** Drags and keyboard moves of one handle, written back through ctx.change. */
export function handleDrag(s: DrawingState, key: string, ctx: ComponentContext, toUnits: (p: Point) => XY) {
  const id = key.slice("shapes.".length);
  const h = s.shapes.find((x): x is HandleShape => x.kind === "handle" && x.id === id);
  const free: Freedom = {
    x: ctx.isLive(`${key}.x`) && ctx.writable(`${key}.x`),
    y: ctx.isLive(`${key}.y`) && ctx.writable(`${key}.y`),
    angle: ctx.isLive(`${key}.angle`) && ctx.writable(`${key}.angle`),
  };
  const active = Boolean(h) && (h?.around ? free.angle : free.x || free.y);
  const grid = h && typeof h.snap === "string" ? gridOf(s.shapes, h.snap) : undefined;
  const write = (moved: Moved, settled: boolean) => {
    const shapes = s.shapes.map((x) => (x === h ? { ...x, ...moved.patch } : x));
    ctx.change({ shapes }, settled && h ? summary(h, moved) : undefined);
  };
  return {
    active,
    move: (p: Point) => {
      if (!h || !active) return;
      const moved = dragTo(h, toUnits(p), free, grid, s.yUp);
      lastMove.set(`${ctx.id}:${key}`, moved);
      write(moved, false);
    },
    end: () => {
      const moved = lastMove.get(`${ctx.id}:${key}`);
      lastMove.delete(`${ctx.id}:${key}`);
      if (moved) write(moved, true);
    },
    key: (e: KeyboardEvent) => {
      if (!h || !active) return;
      const moved = nudge(h, e.key, e.shiftKey, free, s.frame, grid, s.yUp);
      if (!moved) return;
      e.preventDefault();
      write(moved, true);
    },
  };
}

const lastMove = new Map<string, Moved>();
