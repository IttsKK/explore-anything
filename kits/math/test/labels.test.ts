import { describe, expect, it } from "vitest";
import { choose, type Spot } from "../src/shared/jsx/choose.ts";
import { shorten } from "../src/shared/jsx/fit.ts";
import { coincide } from "../src/plot/math.ts";

/** Spots on a line, 40px apart, with what each runs into. */
const row = (...trouble: number[]): Spot[] => trouble.map((t, i) => ({ trouble: t, x: i * 40, y: 0 }));

describe("where a label goes", () => {
  it("takes its cheapest spot the first time, earlier spots winning ties", () => {
    expect(choose(row(0, 0, 0))).toBe(0);
    expect(choose(row(500, 0, 0))).toBe(1);
    expect(choose(row(90, 0))).toBe(1);
  });

  it("keeps its spot while it's clear, even when its favourite comes free", () => {
    expect(choose(row(0, 0, 0), 2, { x: 80, y: 0 })).toBe(2);
  });

  it("stays put while a line only grazes it", () => {
    expect(choose(row(0, 90, 0), 1, { x: 40, y: 0 })).toBe(1);
  });

  it("moves to the nearest clear spot, not its favourite on the far side", () => {
    const spots = row(0, 0, 0, 0, 500, 0);
    expect(choose(spots, 4, { x: 160, y: 0 })).toBe(3);
  });

  it("doesn't move for a spot that's barely better (no flicking back and forth)", () => {
    const spots: Spot[] = [
      { trouble: 120, x: 0, y: 0 },
      { trouble: 110, x: 40, y: 0 },
    ];
    expect(choose(spots, 0, { x: 0, y: 0 })).toBe(0);
  });

  it("while values move, lets a line pass under it but steps aside for a label", () => {
    const crossed: Spot[] = [{ trouble: 160, lines: 160, x: 0, y: 0 }, { trouble: 0, x: 40, y: 0 }];
    expect(choose(crossed, 0, { x: 0, y: 0 }, true)).toBe(0);
    expect(choose(crossed, 0, { x: 0, y: 0 }, false)).toBe(1);
    const covered: Spot[] = [{ trouble: 400, lines: 0, x: 0, y: 0 }, { trouble: 0, x: 40, y: 0 }];
    expect(choose(covered, 0, { x: 0, y: 0 }, true)).toBe(1);
  });

  it("moving, avoids a spot something is heading for", () => {
    const spots: Spot[] = [
      { trouble: 400, x: 40, y: 0 },
      { trouble: 0, rising: 30, x: 80, y: 0 },
      { trouble: 0, rising: 0, x: 0, y: 0 },
    ];
    expect(choose(spots, 0, { x: 40, y: 0 })).toBe(2);
  });

  it("where nothing fits, stays rather than swap one crossed spot for another", () => {
    const crossed: Spot[] = [{ trouble: 604, lines: 204, x: 0, y: 0 }, { trouble: 526, lines: 126, x: 40, y: 0 }, { trouble: 937, lines: 126, x: 80, y: 0 }];
    expect(choose(crossed, 0, { x: 0, y: 0 })).toBe(0);
    // But it does step off a label onto a spot only lines cross.
    const onLabel: Spot[] = [{ trouble: 402, lines: 0, x: 0, y: 0 }, { trouble: 158, lines: 158, x: 40, y: 0 }];
    expect(choose(onLabel, 0, { x: 0, y: 0 })).toBe(1);
  });

  it("over a sweep, changes sides only when its spot is run into", () => {
    // A line sweeps across spot 0 (frames 10–14); the label leaves once, then stays where it went.
    let choice: number | undefined;
    let switches = 0;
    for (let f = 0; f < 30; f++) {
      const spots = row(f >= 10 && f <= 14 ? 160 : 0, 0, 0);
      const next = choose(spots, choice, choice === undefined ? undefined : spots[choice]);
      if (choice !== undefined && next !== choice) switches++;
      choice = next;
    }
    expect(switches).toBe(1);
  });
});

describe("a label too wide for its drawing", () => {
  const width = (t: string) => t.length * 7;

  it("is left whole when it fits", () => {
    expect(shorten("Price per apple", 200, width)).toBe("Price per apple");
  });

  it("drops whole words, with an ellipsis", () => {
    expect(shorten("Price per apple", 70, width)).toBe("Price per…");
    expect(shorten("Price per apple", 50, width)).toBe("Price…");
  });

  it("never cuts a word in half", () => {
    expect(shorten("Elasticity", 20, width)).toBe("Elasticity");
    expect(shorten("Elasticity of demand", 20, width)).toBe("Elasticity…");
  });
});

describe("curves that coincide", () => {
  const view = { x: [0, 10] as [number, number], y: [0, 10] as [number, number] };

  it("knows a curve lying exactly under another", () => {
    expect(coincide((x) => 10 - x, (x) => 10 + 0 - x, view.x, view.y, 0.05)).toBe(true);
  });

  it("tells them apart once one moves", () => {
    expect(coincide((x) => 10 - x, (x) => 11 - x, view.x, view.y, 0.05)).toBe(false);
  });

  it("only compares where both are drawn in view", () => {
    const left = (x: number) => (x < 5 ? 10 - x : Number.NaN);
    expect(coincide(left, (x) => 10 - x, view.x, view.y, 0.05)).toBe(true);
    expect(coincide(() => Number.NaN, (x) => 10 - x, view.x, view.y, 0.05)).toBe(false);
  });
});
