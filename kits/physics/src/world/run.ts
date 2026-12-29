import { Vec2 } from "planck";
import { build, type Built } from "./build.ts";
import type { Setup } from "./setup.ts";

/**
 * One run of a world: worked out from t = 0 in fixed steps and kept, every
 * step, so any moment can be looked up rather than simulated again. The same
 * setup always gives the same numbers.
 */

export const DT = 1 / 240;
/** Runs are never worked out past this. */
export const MAX_T = 120;
/** Numbers kept per body per step: x, y, angle, vx, vy, spin, then the normal and friction forces on it (x, y each). */
export const STRIDE = 10;
const MAX_FRAMES = Math.round(MAX_T / DT) + 1;

/** Air at sea level, kg/m³. */
export const RHO = 1.225;
/** Drag coefficient by shape: a ball, a block face-on, a plate falling flat. */
export const CD = { ball: 0.47, block: 1.05, sheet: 1.28 } as const;

/** The area a body shows the air: a ball's disc, a cube's face, a square sheet. */
export const areaOf = (b: Setup["bodies"][number]) => (b.shape === "ball" ? (Math.PI * b.w * b.w) / 4 : b.w * b.w);

export class Run {
  readonly n: number;
  /** Steps recorded, counting the start. */
  frames = 0;
  data: Float64Array;
  private built: Built | undefined;
  private readonly dragK: number[];

  constructor(
    readonly key: string,
    readonly setup: Setup,
  ) {
    this.n = setup.bodies.length;
    this.data = new Float64Array(Math.max(1, this.n) * STRIDE * 512);
    this.dragK = setup.bodies.map((b) => 0.5 * RHO * setup.air * CD[b.shape] * areaOf(b));
    this.built = build(setup, DT);
    this.record();
  }

  /** The time of the last step worked out. */
  get end(): number {
    return (this.frames - 1) * DT;
  }

  get complete(): boolean {
    return this.frames >= MAX_FRAMES;
  }

  /** Works the run out up to time `t` (capped at MAX_T), stopping early if `deadline` (performance.now()) passes. True once it reaches t. */
  extend(t: number, deadline = Infinity): boolean {
    const target = Math.min(MAX_FRAMES - 1, Math.ceil(Math.max(0, t) / DT - 1e-9));
    let k = 0;
    while (this.frames - 1 < target) {
      if ((++k & 15) === 0 && performance.now() > deadline) return false;
      this.step();
    }
    return true;
  }

  private step(): void {
    const b = this.built!;
    const { attractors } = this.setup;
    b.bodies.forEach((body, i) => {
      const v = body.getLinearVelocity();
      const k = this.dragK[i]!;
      let fx = 0;
      let fy = 0;
      if (k > 0) {
        const speed = Math.hypot(v.x, v.y);
        fx -= k * speed * v.x;
        fy -= k * speed * v.y;
      }
      if (attractors.length) {
        const p = body.getPosition();
        const m = body.getMass();
        for (const a of attractors) {
          const dx = a.x - p.x;
          const dy = a.y - p.y;
          const r = Math.hypot(dx, dy);
          if (r < 1e-6) continue;
          const f = (m * a.pull * a.radius * a.radius) / (r * r);
          fx += (f * dx) / r;
          fy += (f * dy) / r;
        }
      }
      if (fx || fy) body.applyForceToCenter(Vec2(fx, fy));
    });
    b.contact.fill(0);
    b.world.step(DT, 8, 3);
    // A body that hits a planet digs in where it lands, like a cannonball (it would otherwise roll round forever).
    for (const i of b.hitPlanet) {
      const body = b.bodies[i]!;
      if (body.isStatic()) continue;
      body.setLinearVelocity(Vec2(0, 0));
      body.setAngularVelocity(0);
      body.setStatic();
    }
    b.hitPlanet.clear();
    this.record();
    // The start has no step before it: give it the forces of the first step, so arrows show at t = 0.
    if (this.frames === 2) for (let i = 0; i < this.n; i++) this.data.copyWithin(i * STRIDE + 6, this.n * STRIDE + i * STRIDE + 6, this.n * STRIDE + i * STRIDE + 10);
  }

  private record(): void {
    const b = this.built!;
    const need = (this.frames + 1) * this.n * STRIDE;
    if (need > this.data.length) {
      const next = new Float64Array(Math.min(MAX_FRAMES * this.n * STRIDE, this.data.length * 2));
      next.set(this.data);
      this.data = next;
    }
    let o = this.frames * this.n * STRIDE;
    b.bodies.forEach((body, i) => {
      const p = body.getPosition();
      const v = body.getLinearVelocity();
      const d = this.data;
      d[o] = p.x;
      d[o + 1] = p.y;
      d[o + 2] = body.getAngle();
      d[o + 3] = v.x;
      d[o + 4] = v.y;
      d[o + 5] = body.getAngularVelocity();
      d[o + 6] = b.contact[i * 4]!;
      d[o + 7] = b.contact[i * 4 + 1]!;
      d[o + 8] = b.contact[i * 4 + 2]!;
      d[o + 9] = b.contact[i * 4 + 3]!;
      o += STRIDE;
    });
    this.frames++;
  }

  /** Reads one number of body `i` at step `f` (clamped to what's worked out). */
  at(f: number, i: number, field: number): number {
    const k = Math.max(0, Math.min(this.frames - 1, f));
    return this.data[(k * this.n + i) * STRIDE + field]!;
  }
}
