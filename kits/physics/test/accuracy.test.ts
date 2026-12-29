import { describe, expect, it } from "vitest";
import { measure } from "../src/world/measure.ts";
import { DT, Run } from "../src/world/run.ts";
import { poseAt } from "../src/world/sample.ts";
import { keyOf, resolveSetup } from "../src/world/setup.ts";
import { world } from "../src/world/spec.ts";

/** A run of a world written as the AI would write it. */
export function runOf(state: Record<string, unknown>, until = 10): Run {
  const setup = resolveSetup(world.state.parse(state));
  const run = new Run(keyOf(setup), setup);
  run.extend(until);
  return run;
}

const near = (a: number, b: number, rel: number) => expect(Math.abs(a - b) / Math.abs(b), `${a} vs ${b}`).toBeLessThan(rel);
const rad = (d: number) => (d * Math.PI) / 180;
const travelled = (run: Run, t0: number, t1: number) => {
  const a = poseAt(run, 0, t0);
  const b = poseAt(run, 0, t1);
  return Math.hypot(b.x - a.x, b.y - a.y);
};

describe("closed forms", () => {
  it("free fall lands within 0.5% of √(2h/g)", () => {
    const run = runOf({ bodies: [{ id: "ball", y: 2.15 }] }, 3);
    near(measure(run, 0, 3).lands!, Math.sqrt((2 * 2) / 9.8), 0.005);
  });

  it("a block on a frictionless ramp accelerates at g·sinθ", () => {
    const run = runOf({ ground: false, surfaces: [{ id: "ramp", from: [0, 0], angle: 30, length: 10, friction: 0 }], bodies: [{ id: "box", shape: "block", on: "ramp", at: 9 }] }, 1.2);
    // s = ½at² between 0.2 s and 1.2 s, from rest at 0.
    const a = (2 * travelled(run, 0, 1.2)) / 1.2 ** 2;
    near(a, 9.8 * Math.sin(rad(30)), 0.01);
  });

  it("a ball rolls down a ramp at (5/7)·g·sinθ", () => {
    const run = runOf({ ground: false, surfaces: [{ id: "ramp", from: [0, 0], angle: 20, length: 10, friction: 0.5 }], bodies: [{ id: "ball", on: "ramp", at: 9 }] }, 1.2);
    const a = (2 * travelled(run, 0, 1.2)) / 1.2 ** 2;
    near(a, (5 / 7) * 9.8 * Math.sin(rad(20)), 0.01);
  });

  it("a block holds at tanθ just under μ and slides just over", () => {
    const at = (deg: number) => {
      const run = runOf({ surfaces: [{ id: "ramp", from: [0, 0], angle: deg, length: 4, friction: 0.5 }], bodies: [{ id: "box", shape: "block", on: "ramp", at: 3 }] }, 2);
      return measure(run, 0, 2).moved;
    };
    const edge = (Math.atan(0.5) * 180) / Math.PI; // 26.57°
    expect(at(edge - 1)).toBe(0);
    expect(at(edge + 1)).toBe(1);
  });

  it("a circular orbit keeps its radius within 1% over 5 laps", () => {
    const r = 7;
    const v = Math.sqrt((9.8 * 36) / r);
    const period = (2 * Math.PI * r) / v;
    const run = runOf({ attractors: [{ id: "p", radius: 6 }], bodies: [{ id: "c", y: r, vx: v, size: 0.2 }] }, period * 5);
    let worst = 0;
    for (let f = 0; f < run.frames; f += 24) worst = Math.max(worst, Math.abs(Math.hypot(run.at(f, 0, 0), run.at(f, 0, 1)) - r) / r);
    expect(worst).toBeLessThan(0.01);
    const m = measure(run, 0, period * 5);
    near(m.period!, period, 0.002);
    expect(m.orbits).toBe(1);
  });

  it("a slow throw lands on the planet, not round it", () => {
    const run = runOf({ attractors: [{ id: "p", radius: 6 }], bodies: [{ id: "c", y: 7, vx: 3, size: 0.2 }] }, 10);
    const m = measure(run, 0, 10);
    expect(m.landed).toBe(1);
    expect(m.orbits).toBe(0);
    expect(m.period).toBeNull();
    expect(m.around!).toBeGreaterThan(5);
    expect(m.around!).toBeLessThan(90);
  });
});

describe("air", () => {
  it("a sheet falls at its terminal speed, √(mg/k)", () => {
    const run = runOf({ air: 1, bodies: [{ id: "f", shape: "sheet", size: 0.2, mass: 0.005, y: 5 }] }, 3);
    const k = 0.5 * 1.225 * 1.28 * 0.04;
    near(Math.abs(poseAt(run, 0, 2).vy), Math.sqrt((0.005 * 9.8) / k), 0.01);
  });

  it("in a vacuum a feather and a hammer land together", () => {
    const run = runOf({ bodies: [{ id: "h", shape: "block", size: 0.1, y: 2 }, { id: "f", shape: "sheet", size: 0.2, mass: 0.005, x: 1, y: 2 }] }, 2);
    expect(Math.abs(measure(run, 0, 2).lands! - measure(run, 1, 2).lands!)).toBeLessThan(DT * 2);
  });
});

describe("determinism", () => {
  it("works a run out the same twice", () => {
    const state = { air: 1, bodies: [{ id: "a", y: 3, vx: 2 }, { id: "b", shape: "sheet", x: 1, y: 3, mass: 0.01 }] };
    const a = runOf(state, 4);
    const b = runOf(state, 4);
    expect(Array.from(a.data.slice(0, a.frames * a.n * 10))).toEqual(Array.from(b.data.slice(0, b.frames * b.n * 10)));
  });

  it("looks up the same moment however it got there", () => {
    const setup = resolveSetup(world.state.parse({ bodies: [{ id: "a", y: 3, vx: 1 }] }));
    const run = new Run(keyOf(setup), setup);
    run.extend(0.5);
    const early = poseAt(run, 0, 0.37);
    run.extend(5);
    expect(poseAt(run, 0, 0.37)).toEqual(early);
  });
});
