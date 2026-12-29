import { describe, expect, it } from "vitest";
import { patternPairs, visibleCount, wholeCount } from "../src/scene/links.ts";
import { linkShape } from "../src/scene/paths.ts";

const names = (pairs: readonly (readonly [number, number])[]) => pairs.map(([a, b]) => `${"ABCDEFGH"[a]}${"ABCDEFGH"[b]}`);

describe("link patterns", () => {
  it("joins all pairs person by person: n(n−1)/2 of them, A–B, A–C, … then B–C", () => {
    for (const n of [0, 1, 2, 5, 12]) expect(patternPairs({ pattern: "all-pairs" }, n)).toHaveLength((n * (n - 1)) / 2);
    expect(names(patternPairs({ pattern: "all-pairs" }, 5))).toEqual(["AB", "AC", "AD", "AE", "BC", "BD", "BE", "CD", "CE", "DE"]);
  });

  it("chains each item to the next, and closes a ring of three or more", () => {
    expect(names(patternPairs({ pattern: "chain" }, 4))).toEqual(["AB", "BC", "CD"]);
    expect(names(patternPairs({ pattern: "ring" }, 4))).toEqual(["AB", "BC", "CD", "DA"]);
    expect(names(patternPairs({ pattern: "ring" }, 2))).toEqual(["AB"]);
    expect(patternPairs({ pattern: "chain" }, 1)).toEqual([]);
  });

  it("stars from the first item", () => {
    expect(names(patternPairs({ pattern: "star" }, 4))).toEqual(["AB", "AC", "AD"]);
    expect(names(patternPairs({ pattern: "star" }, 2, 3))).toEqual(["AA", "AB", "AC"]);
  });

  it("links between groups: every item to every item, or one-to-one up to the smaller", () => {
    expect(patternPairs({ pattern: "all-pairs" }, 2, 3)).toEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
    expect(patternPairs({ pattern: "one-to-one" }, 4, 3)).toEqual([[0, 0], [1, 1], [2, 2]]);
  });

  it("lists given pairs from 1, skipping ones whose items aren't there yet", () => {
    expect(patternPairs({ pattern: "list", pairs: [[1, 2], [2, 5], [3, 1]] }, 4)).toEqual([[0, 1], [2, 0]]);
    expect(patternPairs({ pattern: "list", pairs: [[1, 1], [2, 3]] }, 2, 3)).toEqual([[0, 0], [1, 2]]);
  });

  it("shows whole links, in order, up to the total", () => {
    expect(visibleCount(undefined, 10)).toBe(10);
    expect(visibleCount(3, 10)).toBe(3);
    expect(visibleCount(2.6, 10)).toBe(2);
    expect(visibleCount(2.9999999999, 10)).toBe(3);
    expect(visibleCount(14, 10)).toBe(10);
    expect(visibleCount(-1, 10)).toBe(0);
    expect(wholeCount(4.6)).toBe(5);
  });
});

describe("link shapes", () => {
  it("shrink to a point while two items overlap, instead of turning inside out", () => {
    const at = (x: number) => linkShape({ x: 0, y: 0 }, { x, y: 0.3 }, [10, 10], undefined, false).d;
    // Two items passing each other: the line doesn't spin as the tiny gap between them changes direction.
    expect(at(4)).toMatch(/^M(\S+) (\S+)L\1 \2$/);
    expect(at(-4)).toMatch(/^M(\S+) (\S+)L\1 \2$/);
    expect(at(60)).toBe("M10.0 0.0L50.0 0.3");
  });
});
