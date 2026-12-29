import { describe, expect, it } from "vitest";
import { cellAt, numberEvery, orderOf, rowIndex, colIndex, wholeShown, type Addressing } from "../src/drawing/grid.ts";

const knit: Addressing = { rows: 8, cols: 12, from: "bottom-right", snake: true };

describe("grid addressing", () => {
  it("starts at the from corner", () => {
    expect(cellAt(knit, 0)).toEqual({ r: 7, c: 11 });
    expect(cellAt({ ...knit, from: "top-left" }, 0)).toEqual({ r: 0, c: 0 });
    expect(cellAt({ ...knit, from: "bottom-left" }, 0)).toEqual({ r: 7, c: 0 });
  });

  it("runs row 1 away from the corner, then snakes back on row 2", () => {
    expect(cellAt(knit, 11)).toEqual({ r: 7, c: 0 });
    expect(cellAt(knit, 12)).toEqual({ r: 6, c: 0 });
    expect(cellAt(knit, 23)).toEqual({ r: 6, c: 11 });
    expect(cellAt({ ...knit, snake: false }, 12)).toEqual({ r: 6, c: 11 });
  });

  it("orders every cell once, and orderOf undoes cellAt", () => {
    for (const a of [knit, { ...knit, snake: false, from: "top-right" as const }]) {
      const seen = new Set<string>();
      for (let i = 0; i < a.rows * a.cols; i++) {
        const cell = cellAt(a, i);
        seen.add(`${cell.r},${cell.c}`);
        expect(orderOf(a, cell)).toBe(i);
      }
      expect(seen.size).toBe(a.rows * a.cols);
    }
  });

  it("numbers rows and columns from the corner", () => {
    expect(rowIndex(knit, 1)).toBe(7);
    expect(colIndex(knit, 1)).toBe(11);
  });

  it("rounds and clamps a live count", () => {
    expect(wholeShown(3.6, 10)).toBe(4);
    expect(wholeShown(-2, 10)).toBe(0);
    expect(wholeShown(99, 10)).toBe(10);
    expect(wholeShown(undefined, 10)).toBeUndefined();
    expect(wholeShown(Number.NaN, 10)).toBeUndefined();
  });

  it("thins edge numbers on small cells", () => {
    expect(numberEvery(20)).toBe(1);
    expect(numberEvery(12)).toBe(2);
    expect(numberEvery(6)).toBe(5);
  });
});
