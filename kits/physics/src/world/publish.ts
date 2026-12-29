import type { Scalar } from "@explore/protocol";
import { measure } from "./measure.ts";
import { bodyAt, type Blend } from "./moment.ts";
import { DT, type Run } from "./run.ts";
import { energyAtFrame, heightAt, kineticAt, storedAt } from "./sample.ts";

type Values = Record<string, Scalar | null>;

/** What a world publishes about the moment on screen. */
export function nowValues(r: Blend, t: number): Values {
  const run = r.shown;
  const out: Values = { time: t };
  let kinetic = 0;
  let stored = 0;
  let px = 0;
  let py = 0;
  for (const b of run.setup.bodies) {
    const p = bodyAt(r, b.id, t)!;
    const i = run.setup.bodies.indexOf(b);
    const f = Math.min(run.frames - 1, Math.round(t / DT));
    const ke = kineticAt(b, p.vx, p.vy, run.at(f, i, 5));
    kinetic += ke;
    stored += storedAt(run.setup, b, p.x, p.y);
    px += b.mass * p.vx;
    py += b.mass * p.vy;
    Object.assign(out, {
      [`bodies.${b.id}.x`]: p.x,
      [`bodies.${b.id}.y`]: p.y,
      [`bodies.${b.id}.vx`]: p.vx,
      [`bodies.${b.id}.vy`]: p.vy,
      [`bodies.${b.id}.speed`]: Math.hypot(p.vx, p.vy),
      [`bodies.${b.id}.ke`]: ke,
      [`bodies.${b.id}.height`]: heightAt(run.setup, b, p.x, p.y, p.angle),
    });
  }
  const start = energyAtFrame(run, 0);
  const total = kinetic + stored;
  Object.assign(out, {
    "energy.kinetic": kinetic,
    "energy.stored": stored,
    "energy.total": total,
    "energy.lost": Math.max(0, start.kinetic + start.stored - total),
    "momentum.x": px,
    "momentum.y": py,
  });
  return out;
}

/** What a world publishes about its whole run, under `prefix` ("" or "ghost."). */
export function runValues(run: Run, until: number, prefix = ""): Values {
  const out: Values = {};
  run.setup.bodies.forEach((b, i) => {
    for (const [k, v] of Object.entries(measure(run, i, until))) out[`${prefix}bodies.${b.id}.${k}`] = v;
  });
  return out;
}

/** Sets every key of `before` that `after` lacks to null, so a removed body's numbers clear. */
export function cleared(before: Values, after: Values): Values {
  const out: Values = {};
  for (const k of Object.keys(before)) if (!(k in after)) out[k] = null;
  return { ...out, ...after };
}

/** Nulls for every whole-run number of these bodies (and their ghosts): a new setup's old numbers no longer hold. */
export function stale(ids: string[], keys: string[]): Values {
  const out: Values = {};
  for (const prefix of ["", "ghost."]) for (const id of ids) for (const k of keys) out[`${prefix}bodies.${id}.${k}`] = null;
  return out;
}
