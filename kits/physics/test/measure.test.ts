import { describe, expect, it } from "vitest";
import { measure } from "../src/world/measure.ts";
import { nowValues, runValues } from "../src/world/publish.ts";
import { rangeOf, seriesOf } from "../src/world/series.ts";
import { runOf } from "./accuracy.test.ts";

describe("whole-run measures", () => {
  it("publishes a 0/1 flag beside every number that can be missing", () => {
    const rolling = runOf({ bodies: [{ id: "ball", vx: 2 }] }, 3);
    const m = measure(rolling, 0, 3);
    expect(m.lands).toBeNull();
    expect(m.landed).toBe(0);
    expect(m.landX).toBeNull();
    expect(m.stops).toBeNull();
    expect(m.stopped).toBe(0);
    expect(m.moved).toBe(1);
  });

  it("finds a throw's landing, peak and bounce period", () => {
    const run = runOf({ bodies: [{ id: "ball", size: 0.2, vx: 3, vy: 5, bounce: 0.5 }] }, 3);
    const m = measure(run, 0, 3);
    // From the ground at 5 m/s up: lands after 2·5/9.8 s, 3 m/s across.
    expect(m.lands!).toBeCloseTo((2 * 5) / 9.8, 2);
    expect(m.landX!).toBeCloseTo(3 * ((2 * 5) / 9.8), 1);
    // The stepper loses about v·dt/2 off the top: within 1%.
    expect(Math.abs(m.peak - (0.1 + 25 / (2 * 9.8)))).toBeLessThan(0.015);
    expect(m.period).not.toBeNull();
  });

  it("catches a landing fast enough to hit and bounce within one step", () => {
    // From 50 m it arrives at 31 m/s, 13 cm a step: the recorded height never gets within touching distance.
    for (const bounce of [0.6, 0]) {
      const run = runOf({ bodies: [{ id: "ball", size: 0.4, mass: 5, y: 50, bounce }] }, 6);
      const m = measure(run, 0, 6);
      expect(m.landed).toBe(1);
      expect(Math.abs(m.lands! - Math.sqrt((2 * 49.8) / 9.8))).toBeLessThan(0.01);
      expect(m.landSpeed!).toBeGreaterThan(30);
    }
  });

  it("knows a block that holds never moves, and one that slides comes to rest on the floor", () => {
    const run = runOf({ surfaces: [{ id: "ramp", from: [0, 0], angle: 35, length: 2, friction: 0.5, sliding: 0.3 }], bodies: [{ id: "box", shape: "block", on: "ramp", at: 1.5 }] }, 6);
    const m = measure(run, 0, 6);
    expect(m.moved).toBe(1);
    expect(m.stopped).toBe(1);
    expect(m.stopX!).toBeLessThan(0);
    // Arriving at the bottom: √(2·g(sinθ − μ cosθ)·s), before the knock onto the floor. Its front
    // corner meets the floor up to half a block (0.2 m) early, so s is between 1.3 and 1.5 m.
    const a = 9.8 * (Math.sin((35 * Math.PI) / 180) - 0.3 * Math.cos((35 * Math.PI) / 180));
    expect(m.bottomSpeed).toBeGreaterThan(Math.sqrt(2 * a * 1.3) - 0.02);
    expect(m.bottomSpeed).toBeLessThan(Math.sqrt(2 * a * 1.5) + 0.02);
  });
});

describe("what a world publishes", () => {
  it("names every number by body id, and the world's energy and momentum", () => {
    const run = runOf({ bodies: [{ id: "ball", y: 2 }] }, 2);
    const now = nowValues({ shown: run, mix: 1 }, 0.3);
    expect(now["bodies.ball.vy"]).toBeCloseTo(-9.8 * 0.3, 1);
    expect(now["energy.lost"] as number).toBeLessThan(0.01 * 9.8 * 2);
    expect(runValues(run, 2, "ghost.")["ghost.bodies.ball.landed"]).toBe(1);
  });
});

describe("the graph's scale", () => {
  it("keeps zero in view, so a flat line looks flat", () => {
    expect(rangeOf([Float64Array.from([6.96, 7, 6.98])]).lo).toBe(0);
  });

  it("samples a run's measure over time", () => {
    const run = runOf({ bodies: [{ id: "ball", y: 2, bounce: 0 }] }, 1);
    const s = seriesOf(run, "ball.y", 1, 10);
    expect(s[0]).toBeCloseTo(2, 2);
    expect(s[10]).toBeCloseTo(0.15, 1);
  });
});
