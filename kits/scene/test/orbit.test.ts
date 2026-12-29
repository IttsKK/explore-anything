import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// The toolbox is a plain script for the sandbox: load it as the sandbox does.
const source = readFileSync(new URL("../src/live/runtime/orbit.js", import.meta.url), "utf8");
interface Orbit {
  reset(o?: object): Orbit; advance(s: number): Orbit; circular(alt?: number): number; escape(alt?: number): number; period(alt?: number): number; gravityAt(alt: number): number;
  fall(s: number): { distance: number }; altitude: number; speed: number; gravity: number; laps: number; landed: boolean; downrange: number; time: number;
}
const exa = {} as { orbit(o?: object): Orbit };
new Function("__EXA_KIT__", source)((install: (l: typeof exa) => void) => install(exa));

it("knows the space station's numbers", () => {
  const o = exa.orbit({ altitude: 400 });
  expect(o.circular()).toBeCloseTo(7.67, 2);
  expect(o.period() / 60).toBeCloseTo(92.4, 0);
  expect(o.gravityAt(0)).toBeCloseTo(9.82, 2);
  expect(o.gravityAt(400) / o.gravityAt(0)).toBeCloseTo(0.885, 2);
  expect(o.escape(0)).toBeCloseTo(11.19, 2);
});

it("closes a circular orbit after one period and keeps its energy", () => {
  const o = exa.orbit({ altitude: 400 });
  o.advance(o.period() * 5);
  expect(o.laps).toBeCloseTo(5, 3);
  expect(o.altitude).toBeCloseTo(400, 0);
});

it("measures how far gravity pulls it off a straight line", () => {
  // The case a freeform lesson got wrong: 10 minutes at 1,593 km is about 1,120 km, not 8,360.
  expect(exa.orbit({ altitude: 1593 }).fall(600).distance).toBeCloseTo(1120, -1);
  // Over a second it's the familiar half g t squared.
  expect(exa.orbit({ altitude: 400 }).fall(1).distance * 1000).toBeCloseTo(4.35, 1);
});

it("falls straight down with no push, lands farther with a bigger one, and misses at orbital speed", () => {
  const land = (speed: number) => exa.orbit({ altitude: 400, speed }).advance(5000);
  expect(land(0)).toMatchObject({ landed: true });
  expect(land(0).downrange).toBeLessThan(1);
  expect(land(0).time).toBeCloseTo(296, -1);
  expect(land(5).downrange).toBeGreaterThan(land(3).downrange);
  expect(land(7.67).landed).toBe(false);
  expect(land(12).speed).toBeGreaterThan(0);
});

it("really flies straight once gravity is switched off", () => {
  const o = exa.orbit({ altitude: 400 }).advance(900) as Orbit & { pull(on: boolean): Orbit; path(s: number, o?: object): number[][]; vx: number; vy: number; x: number; y: number };
  const [x, y, vx, vy] = [o.x, o.y, o.vx, o.vy];
  const ghost = o.path(600, { gravity: false }).at(-1)!;
  expect(o.gravity).toBeGreaterThan(8);
  o.pull(false).advance(600);
  expect([o.x, o.y]).toEqual([expect.closeTo(x + vx * 600, 3), expect.closeTo(y + vy * 600, 3)]);
  expect(ghost).toEqual([expect.closeTo(o.x, 3), expect.closeTo(o.y, 3)]);
  expect(o.gravity).toBe(0);
  expect(o.reset().gravity).toBeGreaterThan(8);
});
