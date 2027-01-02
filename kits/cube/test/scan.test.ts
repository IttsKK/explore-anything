import { describe, expect, it } from "vitest";
import { applyMoves, FACES, parseMoves, SOLVED, type Face } from "../src/model/cube.ts";
import { Evidence } from "../src/scan/evidence.ts";
import type { Flat } from "../src/scan/grid.ts";
import { words } from "../src/scan/coach.ts";
import { Reader, type Look } from "../src/scan/reader.ts";
import { wayTo } from "../src/scan/steer.ts";
import { scan } from "./learner.ts";
import { sway } from "./sway.ts";
import dim from "./dim-scan.json" with { type: "json" };
import real from "./real-scan.json" with { type: "json" };

const CUBE = applyMoves(SOLVED, parseMoves("R U2 F' L D2 B R' U F2 L' D R2 F"));
/** What the camera makes of each square: its own colour fits, the rest don't. */
const seen = (cube: string, miss = 600) => [...cube].map((c) => FACES.map((f) => (f === c ? 0 : miss)));

describe("scanning", () => {
  it("reads a real cube from a real scan: hand held, moving, in a dim room", () => {
    const reader = new Reader();
    let last: Look | undefined;
    for (const [ms, sides] of real.looks as [number, [number[], number[], number[], number][]][]) {
      last = reader.take(sides.map(([map, c, clear, found]): Flat => ({ map, clear, found, colours: Array.from({ length: 9 }, (_, i) => [c[i * 3]!, c[i * 3 + 1]!, c[i * 3 + 2]!]) })), ms);
      if (last.reading) break;
    }
    expect(last?.sure).toBe(true);
    expect(last?.reading?.cube).toBe(real.cube);
  });
  it("reads one with no lines between its squares, in dim light the camera keeps adjusting to", () => {
    const reader = new Reader();
    let last: Look | undefined;
    for (const [ms, sides] of dim.looks as [number, [number[], number[], number[], number][]][]) {
      last = reader.take(sides.map(([map, c, clear, found]): Flat => ({ map, clear, found, colours: Array.from({ length: 9 }, (_, i) => [c[i * 3]!, c[i * 3 + 1]!, c[i * 3 + 2]!]) })), ms);
      if (last.reading) break;
    }
    expect([last?.sure, last?.reading?.cube]).toEqual([true, dim.cube]);
  });
  // Seeds of the pretend webcam: with stickers in warm light, without in dim light, and a solved cube.
  it.each([[25 * 7919, 25], [1 * 7919, 0]])("leads someone who follows it to a whole cube, seed %i after %i turns", (seed, turns) => {
    const { cube, look } = scan(seed, turns, 300);
    expect(look.sure).toBe(true);
    expect(look.reading?.cube).toBe(cube);
  }, 60000);
  it("finds the squares when neighbours of one colour run together", () => {
    const { cube, look } = scan(3 * 7919, 25, 320, true);
    expect([look.sure, look.reading?.cube]).toEqual([true, cube]);
  }, 60000);
});

describe("which way to turn it next", () => {
  it("carries on round, then tips for the top and bottom, and says when it's two away", () => {
    const round: Face[] = ["U", "R", "D", "L"];
    expect(wayTo("F", ["U", "R", "D", "L", "B"], round, 1)).toEqual({ edge: 1, to: "R", twice: false });
    expect(wayTo("F", ["U", "D"], round, 1)).toEqual({ edge: 0, to: "U", twice: false });
    expect(wayTo("F", ["B"], round, 1)).toEqual({ edge: 1, to: "B", twice: true });
    // Not back the way it came while there's another way.
    expect(wayTo("F", ["L", "U"], round, 1).to).toBe("U");
    // Nor when what's ahead is right round the back.
    expect(wayTo("F", ["L", "B"], round, 1)).toEqual({ edge: 1, to: "B", twice: true });
  });
  it("doesn't change its mind with someone who stops part way and drifts back", () => {
    // This one was sent up before it had seen the side it asked for.
    expect(sway(3)).toMatchObject({ how: "right", broke: 0, sideways: 0 });
  }, 60_000);
  it("says it the way round the learner has it: the camera's right is their left", () => {
    const say = (edge: 0 | 1 | 2 | 3) => words({ do: "turn", from: "F", way: { edge, twice: false }, left: ["R"], squares: "" }).title;
    expect([say(1), say(3)]).toEqual(["Show the camera the left side", "Show the camera the right side"]);
  });
});

describe("settling squares it couldn't see", () => {
  it("knows a cube with nothing hidden, and works out one hidden square by itself", () => {
    const all = new Evidence(seen(CUBE), Array(54).fill(1));
    expect([all.cube, all.doubt]).toEqual([CUBE, []]);
    for (const i of [0, 10, 28, 46]) {
      const e = new Evidence(seen(CUBE).map((row, k) => (k === i ? row.map(() => 0) : row)), Array.from({ length: 54 }, (_, k) => (k === i ? 0 : 1)));
      expect([e.cube, e.doubt]).toEqual([CUBE, []]);
    }
  });
  it("asks about a few it can't work out, and each answer settles others", () => {
    // Both squares of four edges hidden: they could go any way round.
    const hidden = [1, 46, 5, 10, 7, 19, 3, 37];
    const e = new Evidence(seen(CUBE).map((row, k) => (hidden.includes(k) ? row.map(() => 0) : row)), Array.from({ length: 54 }, (_, k) => (hidden.includes(k) ? 0 : 1)));
    expect(e.doubt.length).toBeGreaterThan(3);
    let asked = 0;
    while (e.doubt.length && asked < 9) {
      const i = e.doubt[0]!;
      expect(hidden).toContain(i);
      expect(e.likely(i)).toHaveLength(Math.min(3, Math.max(2, e.likely(i).length)));
      expect(e.tell(i, CUBE[i] as Face)).toBe(true);
      asked++;
    }
    expect(e.cube).toBe(CUBE);
    expect(asked).toBeLessThan(hidden.length);
  });
  it("takes an answer back", () => {
    const hidden = [1, 46, 5, 10, 7, 19, 3, 37];
    const e = new Evidence(seen(CUBE).map((row, k) => (hidden.includes(k) ? row.map(() => 0) : row)), Array.from({ length: 54 }, (_, k) => (hidden.includes(k) ? 0 : 1)));
    const [cube, doubt] = [e.cube, [...e.doubt]];
    e.tell(doubt[0]!, e.likely(doubt[0]!)[1]!);
    expect(e.undo()).toBe(true);
    expect([e.cube, e.doubt]).toEqual([cube, doubt]);
    expect(e.undo()).toBe(false);
  });
  it("puts the rest right when told one square is wrong", () => {
    // Red read as orange and the other way about on two edges that share their other colour.
    const pieces = [...Array(54).keys()].filter((i) => "RL".includes(CUBE[i]!) && i % 9 !== 4);
    const swap = (cube: string) => { for (const a of pieces) for (const b of pieces) { if (CUBE[a] !== "R" || CUBE[b] !== "L") continue; const t = [...cube]; t[a] = "L"; t[b] = "R"; const e = new Evidence(seen(t.join(""), 300), Array(54).fill(1)); if (e.cube === t.join("")) return { a, b, wrong: t.join("") }; } return undefined; };
    const found = swap(CUBE);
    if (!found) return;
    const e = new Evidence(seen(found.wrong, 300), Array(54).fill(1));
    e.tell(found.a, "R");
    expect(e.cube).toBe(CUBE);
  });
  it("won't take an answer no cube could have", () => {
    const e = new Evidence(seen(CUBE), Array(54).fill(1));
    const at = [...CUBE].findIndex((c, i) => c === "U" && i % 9 !== 4 && i % 2 === 1);
    // An edge can't be the same colour twice: pin one side, then try it on the other.
    expect(e.tell(at, "R")).toBe(true);
    const before = e.cube;
    const answers = FACES.map((f) => { const t = new Evidence(seen(CUBE), Array(54).fill(1)); t.tell(at, "R"); return [...Array(54).keys()].filter((i) => i % 9 === 4 && i !== at).every((i) => !t.tell(i, f) || t.cube[i] === f); });
    expect(answers.every(Boolean)).toBe(true);
    expect(e.cube).toBe(before);
  });
});
