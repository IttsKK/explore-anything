import type { ChildShape, ShapeIn } from "./kinds.ts";

/**
 * The numbers in a shape that can glide, by their state path ("shapes.valve.rotate",
 * "shapes.g.children.0.from.1"). A number that follows a lesson value is drawn as it
 * comes; any other number a step changes glides there.
 */

/** Fields that aren't geometry: counts, indexes, or handled on their own (points morph, grid bands step). */
const SKIP = new Set(["kind", "children", "points", "cells", "key", "digits", "rows", "cols", "shown", "row", "col", "snap"]);

export type AnyShape = ShapeIn | ChildShape;

/** Where a shape sits in the state: its id if it has one, else its index. */
export const keyOf = (parent: string, s: AnyShape, i: number) => `${parent}.${s.id ?? i}`;

/** The ids a drawn piece belongs to, from its key: its own and its groups', space-separated (for beats' data-part). */
export const partsOfKey = (key: string) =>
  key
    .split(".")
    .filter((seg) => seg !== "shapes" && seg !== "children" && !/^\d+$/.test(seg))
    .join(" ") || undefined;

/** A part of a shape that has numbers of its own (a section's reach or gate), not a nested shape. */
const isPart = (n: unknown): n is Record<string, unknown> => !!n && typeof n === "object" && !Array.isArray(n) && !("kind" in n);
const segment = (n: unknown, i: number) => {
  const id = (n as { id?: unknown }).id;
  return typeof id === "string" ? id : String(i);
};

/** Every number to glide in one shape, as [path, value]. */
export function numbersOf(key: string, s: AnyShape): [string, number][] {
  const out: [string, number][] = [];
  for (const [field, v] of Object.entries(s)) {
    if (SKIP.has(field)) continue;
    if (typeof v === "number") out.push([`${key}.${field}`, v]);
    else if (Array.isArray(v))
      v.forEach((n, i) => {
        if (typeof n === "number") out.push([`${key}.${field}.${i}`, n]);
        // A section's reaches and gates: their numbers glide too, addressed like the engine's live paths.
        else if (isPart(n)) out.push(...numbersOf(`${key}.${field}.${segment(n, i)}`, n as AnyShape));
      });
  }
  return out;
}

/** A copy of the shape with each number replaced by `get(path, number)`. */
export function withNumbers<T extends AnyShape>(key: string, s: T, get: (path: string, raw: number) => number): T {
  const out: Record<string, unknown> = { ...s };
  for (const [field, v] of Object.entries(s)) {
    if (SKIP.has(field)) continue;
    if (typeof v === "number") out[field] = get(`${key}.${field}`, v);
    else if (Array.isArray(v) && v.every((n) => typeof n === "number")) out[field] = v.map((n, i) => get(`${key}.${field}.${i}`, n as number));
    else if (Array.isArray(v) && v.every(isPart)) out[field] = v.map((n, i) => withNumbers(`${key}.${field}.${segment(n, i)}`, n as AnyShape, get));
  }
  return out as T;
}

/** Walks the tree: each shape with its key, its parent's key and its index among siblings. */
export function walkShapes(shapes: AnyShape[], visit: (s: AnyShape, key: string, depth: number) => void, parent = "shapes", depth = 0): void {
  shapes.forEach((s, i) => {
    const key = keyOf(parent, s, i);
    visit(s, key, depth);
    if ((s.kind === "group" || s.kind === "handle") && s.children) walkShapes(s.children, visit, `${key}.children`, depth + 1);
  });
}

/** All gliding numbers in the drawing that don't follow a lesson value. */
export function stepTargets(shapes: AnyShape[], isLive: (path: string) => boolean): Record<string, number> {
  const out: Record<string, number> = {};
  walkShapes(shapes, (s, key) => {
    for (const [path, v] of numbersOf(key, s)) if (Number.isFinite(v) && !isLive(path)) out[path] = v;
  });
  return out;
}

/** True when two target sets differ (a key added, or a number moved). */
export function changed(a: Record<string, number>, b: Record<string, number>): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return true;
  return ka.some((k) => !(k in b) || Math.abs(a[k]! - b[k]!) > 1e-9);
}

/** The whole drawing with each number replaced by `get(path, number)`, children included. */
export function showShapes<T extends AnyShape>(shapes: T[], get: (path: string, raw: number) => number, parent = "shapes"): T[] {
  return shapes.map((s, i) => {
    const key = keyOf(parent, s, i);
    const out = withNumbers(key, s, get);
    if ((out.kind === "group" || out.kind === "handle") && out.children) (out as { children: AnyShape[] }).children = showShapes(out.children as AnyShape[], get, `${key}.children`);
    return out;
  });
}
