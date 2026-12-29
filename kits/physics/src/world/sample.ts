import { CD, DT, RHO, areaOf, type Run } from "./run.ts";
import type { BodySetup, Setup } from "./setup.ts";

/** A body at one moment, read from a run. Forces in newtons. */
export interface Pose {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  normal: [number, number];
  friction: [number, number];
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Where body `i` is at time t: interpolated between the two steps around it. */
export function poseAt(run: Run, i: number, t: number): Pose {
  const f = Math.max(0, t) / DT;
  const f0 = Math.floor(f);
  const k = Math.min(1, f - f0);
  const g = (field: number) => lerp(run.at(f0, i, field), run.at(f0 + 1, i, field), k);
  const a0 = run.at(f0, i, 2);
  const a1 = run.at(f0 + 1, i, 2);
  // Forces come from whole steps: interpolating them would invent forces mid-bounce.
  const near = k < 0.5 ? f0 : f0 + 1;
  return {
    x: g(0),
    y: g(1),
    angle: lerp(a0, a1, k),
    vx: g(3),
    vy: g(4),
    normal: [run.at(near, i, 6), run.at(near, i, 7)],
    friction: [run.at(near, i, 8), run.at(near, i, 9)],
  };
}

/** The pull of gravity (or the attractors) on a body at (x, y), N. */
export function weightAt(setup: Setup, b: BodySetup, x: number, y: number): [number, number] {
  if (!setup.attractors.length) return [0, -b.mass * setup.gravity];
  let fx = 0;
  let fy = 0;
  for (const a of setup.attractors) {
    const dx = a.x - x;
    const dy = a.y - y;
    const r = Math.hypot(dx, dy) || 1e-6;
    const f = (b.mass * a.pull * a.radius * a.radius) / (r * r);
    fx += (f * dx) / r;
    fy += (f * dy) / r;
  }
  return [fx, fy];
}

/** Air drag on a body moving at (vx, vy), N. */
export function dragAt(setup: Setup, b: BodySetup, vx: number, vy: number): [number, number] {
  const k = 0.5 * RHO * setup.air * CD[b.shape] * areaOf(b);
  const s = Math.hypot(vx, vy);
  return [-k * s * vx, -k * s * vy];
}

/** Stored (gravitational) energy, J: above the ground (or y = 0), or −GMm/r for attractors, offset so it's 0 at the surface. */
export function storedAt(setup: Setup, b: BodySetup, x: number, y: number): number {
  if (!setup.attractors.length) return b.mass * setup.gravity * (y - b.h / 2 - (setup.ground?.y ?? 0));
  let e = 0;
  for (const a of setup.attractors) {
    const r = Math.max(a.radius, Math.hypot(x - a.x, y - a.y));
    e += b.mass * a.pull * a.radius * (1 - a.radius / r);
  }
  return e;
}

/** Kinetic energy, J, counting spin: a rolling ball's energy is part turning. */
export function kineticAt(b: BodySetup, vx: number, vy: number, spin: number): number {
  const inertia = b.shape === "ball" ? 0.4 * b.mass * (b.w / 2) ** 2 : (b.mass * (b.w * b.w + b.h * b.h)) / 12;
  return 0.5 * b.mass * (vx * vx + vy * vy) + 0.5 * inertia * spin * spin;
}

/** Height of a body's lowest point above the ground, or above its nearest planet's surface. */
export function heightAt(setup: Setup, b: BodySetup, x: number, y: number, angle: number): number {
  if (setup.attractors.length) {
    const reach = b.shape === "ball" ? b.w / 2 : Math.max(b.w, b.h) / 2;
    return Math.min(...setup.attractors.map((a) => Math.hypot(x - a.x, y - a.y) - a.radius - reach));
  }
  return lowest(b, y, angle) - (setup.ground?.y ?? 0);
}

/** The y of a body's lowest point. */
export function lowest(b: BodySetup, y: number, angle: number): number {
  if (b.shape === "ball") return y - b.w / 2;
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  return y - (b.h / 2) * c - (b.w / 2) * s;
}

/** Total energy of the world at frame f, J: kinetic plus stored. */
export function energyAtFrame(run: Run, f: number): { kinetic: number; stored: number } {
  let kinetic = 0;
  let stored = 0;
  run.setup.bodies.forEach((b, i) => {
    kinetic += kineticAt(b, run.at(f, i, 3), run.at(f, i, 4), run.at(f, i, 5));
    stored += storedAt(run.setup, b, run.at(f, i, 0), run.at(f, i, 1));
  });
  return { kinetic, stored };
}
