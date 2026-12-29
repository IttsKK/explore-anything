import type { WorldState } from "./spec.ts";

/**
 * A world's setup with every default filled in and every position worked out:
 * the pure input to a run. Two equal setups give bit-identical runs, so the
 * setup's key names a run in the cache.
 */

export type Shape = "ball" | "block" | "sheet";

export interface BodySetup {
  id: string;
  shape: Shape;
  mass: number;
  /** Width across (diameter for a ball). */
  w: number;
  /** Height (equal to w except for a sheet). */
  h: number;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  bounce: number;
}

export interface SurfaceSetup {
  id: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  friction: number;
  sliding: number;
}

export interface AttractorSetup {
  id: string;
  x: number;
  y: number;
  radius: number;
  pull: number;
}

export interface Setup {
  gravity: number;
  air: number;
  ground: { y: number; friction: number } | null;
  bodies: BodySetup[];
  surfaces: SurfaceSetup[];
  attractors: AttractorSetup[];
}

/** Things set down on a surface start this far into it (m), so the contact holds them from the first step. */
const SETTLE = 0.002;

const BOUNCE: Record<Shape, number> = { ball: 0.6, block: 0.1, sheet: 0 };
const rad = (deg: number) => (deg * Math.PI) / 180;

/** A sheet is a thin plate: this much of its width thick (never under 2 cm). */
export const sheetThickness = (w: number) => Math.max(0.02, w * 0.06);

/** A surface's two ends, from either `to` or `angle` and `length`. */
export function surfaceEnds(s: WorldState["surfaces"][number]): { ax: number; ay: number; bx: number; by: number } {
  const [ax, ay] = s.from;
  if (s.angle !== undefined && s.length !== undefined) {
    return { ax, ay, bx: ax + s.length * Math.cos(rad(s.angle)), by: ay + s.length * Math.sin(rad(s.angle)) };
  }
  const [bx, by] = s.to ?? [ax + 1, ay];
  return { ax, ay, bx, by };
}

/** The unit normal of a surface on its upper side (its left side going from a to b, if vertical). */
export function upOf(s: { ax: number; ay: number; bx: number; by: number }): { nx: number; ny: number; ux: number; uy: number; len: number } {
  const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
  const ux = (s.bx - s.ax) / len;
  const uy = (s.by - s.ay) / len;
  let nx = -uy;
  let ny = ux;
  if (ny < 0 || (ny === 0 && nx > 0)) [nx, ny] = [-nx, -ny];
  return { nx, ny, ux, uy, len };
}

export function resolveSetup(s: WorldState): Setup {
  const surfaces = s.surfaces.map((f) => ({ id: f.id, ...surfaceEnds(f), friction: f.friction, sliding: Math.min(f.sliding ?? f.friction, f.friction) }));
  const attractors = s.attractors.map((a) => ({ id: a.id, x: a.x, y: a.y, radius: a.radius, pull: a.pull }));
  const ground = s.ground === false ? null : s.ground ?? (attractors.length ? null : { y: 0, friction: 0.3 });
  const bodies = s.bodies.map((b): BodySetup => {
    const w = b.size;
    const h = b.shape === "sheet" ? sheetThickness(w) : w;
    const common = { id: b.id, shape: b.shape, mass: b.mass, w, h, vx: b.vx, vy: b.vy, bounce: b.bounce ?? BOUNCE[b.shape] };
    const surface = b.on === undefined ? undefined : surfaces.find((f) => f.id === b.on);
    if (surface) {
      const { nx, ny, ux, uy, len } = upOf(surface);
      const along = Math.min(len, Math.max(0, b.at ?? len / 2));
      const lift = h / 2 - SETTLE;
      const angle = b.shape === "ball" ? 0 : Math.atan2(uy, ux) + (ux < 0 ? Math.PI : 0);
      return { ...common, x: surface.ax + ux * along + nx * lift, y: surface.ay + uy * along + ny * lift, angle: wrapAngle(angle) };
    }
    const y = b.y ?? (ground ? ground.y + h / 2 - SETTLE : 0);
    return { ...common, x: b.x, y, angle: 0 };
  });
  return { gravity: attractors.length ? 0 : s.gravity ?? 9.8, air: s.air, ground, bodies, surfaces, attractors };
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Names a setup: equal setups share one cached run. */
export const keyOf = (setup: Setup): string => JSON.stringify(setup);

/** The state the ghost's run is worked out from: the world with the ghost's differences applied. */
export function ghostState(s: WorldState): WorldState | undefined {
  const g = s.ghost;
  if (!g) return undefined;
  return {
    ...s,
    gravity: g.gravity ?? s.gravity,
    air: g.air ?? s.air,
    bodies: s.bodies.map((b) => ({ ...b, ...(g.bodies?.[b.id] ?? {}) })),
    surfaces: s.surfaces.map((f) => {
      const d = g.surfaces?.[f.id];
      if (!d) return f;
      if (d.angle === undefined) return { ...f, ...d };
      const e = surfaceEnds(f);
      return { ...f, ...d, to: undefined, length: f.length ?? Math.hypot(e.bx - e.ax, e.by - e.ay) };
    }),
  };
}

/**
 * Names the part of a world's physics that only a step or the AI changes: every number
 * that follows a lesson value is left out. When the setup changes but this doesn't, the
 * change came from a live value, which glides (or follows a drag) on its own.
 */
export function fixedKey(s: WorldState, isLive: (path: string) => boolean): string {
  const walk = (v: unknown, path: string): unknown => {
    if (typeof v === "number") return isLive(path) ? "~" : v;
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}.${(x as { id?: string })?.id ?? i}`));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k)]));
    return v;
  };
  return JSON.stringify(walk({ gravity: s.gravity, air: s.air, ground: s.ground, bodies: s.bodies, surfaces: s.surfaces, attractors: s.attractors }, ""));
}
