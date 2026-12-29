import { describe, expect, it, vi } from "vitest";
import { at, type Flat } from "../src/scan/grid.ts";
import { Known, Memory, type Link } from "../src/scan/memory.ts";
import { dot, facing, like, mapOf, OUTS, outOf, poseOf, settle, turned, type Pose } from "../src/scan/pose.ts";
import { facesOf } from "../src/scan/solve.ts";
import type { Tile } from "../src/scan/tiles.ts";
import { Tracker, type Held } from "../src/scan/track.ts";

vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
const { arc, Outline } = await import("../src/scan/outline.svelte.ts");

const PIC = { data: new Uint8ClampedArray(496 * 400 * 4).fill(120), width: 496, height: 400 };
const LENS = { f: 720, x: 248, y: 200 };
const FLAT: Pose = { axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], mid: [0, 0, 18] };
const corner = turned(turned(FLAT, [0, 0.7, 0]), [0.5, 0, 0]);
const shows = (p: Pose) => OUTS.filter((o) => facing(p, o) > 0.16);
const flat = (map: number[]): Flat => ({ map, colours: Array.from({ length: 9 }, () => [120, 120, 120]), clear: Array(9).fill(1), found: 9 });
/** The nine patches of a side, in the half-size picture. */
const patches = (map: number[]): Tile[] => [-1, 0, 1].flatMap((v) => [-1, 0, 1].map((u) => {
  const [p, r, d] = [at(map, u, v), at(map, u + 0.46, v), at(map, u, v + 0.46)];
  return { x: p[0] / 2, y: p[1] / 2, a: [r[0] - p[0], r[1] - p[1]], b: [d[0] - p[0], d[1] - p[1]] } as Tile;
}));
const POSTER = [13, 0, 60, 0, 13, 330, 0, 0].map((v) => v * 1.4);
/** What's found in a picture of this cube, and of something in the room that looks like a side of one. */
const film = (p: Pose | undefined, poster: boolean) => { const maps = [...(poster ? [POSTER] : []), ...(p ? shows(p).map((o) => mapOf(p, LENS, o)) : [])]; return [maps.flatMap(patches), maps.map(flat)] as const; };

describe("following the whole cube", () => {
  it("works out how a cube is held from one side, and puts a nudged one back", () => {
    for (const o of shows(corner)) expect(like(poseOf(mapOf(corner, LENS, o), LENS)!, corner).angle).toBeLessThan(0.001);
    const points = shows(corner).map((o) => { const on = [0, 0, 0] as [number, number, number]; on[o[0]] = o[1] * 1.5; const [x, y] = at(mapOf(corner, LENS, o), 0, 0); return { on, x, y, w: 1 }; });
    expect(like(settle(turned(corner, [0.1, -0.1, 0.08]), LENS, points, undefined, 8), corner).angle).toBeLessThan(0.01);
  });
  it("knows its sides as it turns, right round to the back", () => {
    const t = new Tracker();
    let p = corner;
    const first = t.follow(PIC, ...film(p, false), 2, 0)!;
    expect(first.sides).toHaveLength(3);
    const start = like(p, first.pose).pose;
    for (let i = 1; i <= 24; i++) { p = turned(p, [0, Math.PI / 24, 0]); const h = t.follow(PIC, ...film(p, false), 2, i * 60)!; expect(h.run).toBe(first.run); }
    // Turned halfway, the direction that was to the right is to the left.
    const last = t.follow(PIC, ...film(p, false), 2, 1500)!;
    expect(dot(last.pose.axes[0], start.axes[0])).toBeLessThan(0.2);
  });
  it("isn't taken in by a poster that looks like a side", () => {
    const t = new Tracker();
    for (let i = 0; i < 6; i++) { const h = t.follow(PIC, ...film(turned(corner, [0, i * 0.03, 0]), true), 2, i * 60)!; expect(h.sides).toHaveLength(3); }
    // The cube's gone and only the poster is left.
    for (let i = 0; i < 20; i++) expect(t.follow(PIC, ...film(undefined, true), 2, 1000 + i * 60)).toBeUndefined();
  });
  it("tells sides by how they meet when the colours could go either way", () => {
    const side = (costs: number[]) => { const k = new Known(); k.looks = 30; k.weight.fill(5); k.fits[4] = costs.map((c) => c * 5); return k; };
    // Yellow seen a little nearer white, orange a little nearer red. Blue is plain.
    const [yellow, orange, blue] = [side([0, 900, 900, 60, 900, 900]), side([900, 0, 900, 900, 50, 900]), side([900, 900, 900, 900, 900, 0])];
    const link = (a: Known, edgeA: number, b: Known, edgeB: number): Link => ({ a, edgeA, b, edgeB, seen: 40 });
    const links = [link(yellow, 2, blue, 0), link(orange, 0, blue, 3), link(orange, 3, yellow, 3)];
    const named = facesOf([yellow, orange, blue], links);
    // Any of the four that could be so round this corner, but never a mirror image of one.
    expect([named.D === yellow && named.L === orange, named.U === yellow && named.R === orange].filter(Boolean)).toHaveLength(1);
  });
});

describe("remembering sides", () => {
  it("sees a side again after forgetting a glimpse of it", () => {
    const memory = new Memory();
    const [front] = shows(FLAT) as [(typeof OUTS)[number]];
    const side = flat(mapOf(FLAT, LENS, front));
    const fits = Array.from({ length: 9 }, () => [0, 600, 600, 600, 600, 600]);
    const held = (on: boolean) => ({ run: 1, pose: FLAT, room: [], sides: on ? [{ out: front, flat: side, x: [1, 0, 0], y: [0, 1, 0] }] : [] }) as unknown as Held;
    const look = (on: boolean, times: number) => { for (let i = 0; i < times; i++) memory.follow(held(on), on ? [fits] : []); };
    look(true, 2);
    look(false, 50);
    expect(memory.known).toHaveLength(0);
    look(true, 6);
    expect(memory.sides()).toHaveLength(1);
  });
});

describe("what's drawn over the camera", () => {
  const look = (p: Pose, looks: number, run = 1) => { const sides = shows(p).map((o) => { const f = flat(mapOf(p, LENS, o)); return { out: OUTS.indexOf(o), flat: f, x: p.axes.map((a) => Math.round(dot(a, p.axes[(o[0] + 1) % 3]!))) as never, y: p.axes.map((a) => Math.round(dot(a, p.axes[(o[0] + 2) % 3]!))) as never }; }); return { held: { pose: p, lens: LENS, run, looks, sides, room: [] }, shown: sides.map((s) => ({ flat: s.flat, face: "F" as const, names: [], done: false })), wish: { do: "wait" as const }, took: [] }; };
  it("joins its sides up, so two that meet share their corners", () => {
    const o = new Outline();
    for (let i = 0; i < 6; i++) o.follow(look(turned(corner, [0, i * 0.04, 0]), i + 1), i * 60, false);
    expect(o.sides).toHaveLength(3);
    const corners = o.sides.flatMap(({ map }) => ([[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]] as const).map(([x, y]) => at(map, x, y).map((v) => Math.round(v * 10)).join()));
    // Twelve corners of three sides that meet are seven places.
    expect(new Set(corners).size).toBe(7);
  });
  it("stays through a blink and then goes", () => {
    const o = new Outline();
    for (let i = 0; i < 4; i++) o.follow(look(corner, i + 1), i * 60, false);
    const none = { shown: [], wish: { do: "wait" as const }, took: [] };
    o.follow(none, 400, false);
    expect([o.sides.length, o.away]).toEqual([3, false]);
    o.follow(none, 800, false);
    expect(o.away).toBe(true);
    o.follow(none, 1100, false);
    expect(o.sides).toHaveLength(0);
  });
  it("points from the side that's wanted to the front, and stops once it's there", () => {
    const right = arc(FLAT, LENS, outOf(FLAT, [0, 1]))!;
    expect(right.line[0]![0]).toBeGreaterThan(right.line.at(-1)![0] + 40);
    const below = arc(FLAT, LENS, outOf(FLAT, [1, 1]))!;
    expect(below.line[0]![1]).toBeGreaterThan(below.line.at(-1)![1] + 40);
    expect(arc(FLAT, LENS, [0.2, 0, -0.98])).toBeUndefined();
  });
});
