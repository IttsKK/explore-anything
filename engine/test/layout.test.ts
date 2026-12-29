import { describe, expect, it } from "vitest";
import { place } from "../src/index.ts";

const at = (id: string, col: number, row: number, cols: number, rows: number) => ({ id, region: { col, row, cols, rows } });

describe("place", () => {
  it("uses the default size at the first free spot", () => {
    expect(place(undefined, { cols: 2, rows: 2 }, []).region).toEqual({ col: 1, row: 1, cols: 2, rows: 2 });
    expect(place(undefined, { cols: 2, rows: 2 }, [at("a", 1, 1, 2, 2)]).region).toEqual({ col: 3, row: 1, cols: 2, rows: 2 });
  });

  it("shifts left when a region would overflow the grid", () => {
    const { region, notes } = place({ col: 4, cols: 2 }, { cols: 2, rows: 1 }, []);
    expect(region.col).toBe(3);
    expect(notes[0]).toMatch(/Moved left/);
  });

  it("keeps the row but changes column on a collision when possible", () => {
    const { region, notes } = place({ col: 1, row: 1, cols: 2, rows: 1 }, { cols: 2, rows: 1 }, [at("plot", 1, 1, 2, 1)]);
    expect(region).toEqual({ col: 3, row: 1, cols: 2, rows: 1 });
    expect(notes[0]).toMatch(/overlapped "plot"/);
  });

  it("moves down when the row is full", () => {
    const { region, notes } = place({ col: 1, row: 1, cols: 4, rows: 1 }, { cols: 4, rows: 1 }, [at("plot", 1, 1, 4, 2)]);
    expect(region.row).toBe(3);
    expect(notes.join(" ")).toMatch(/moved down/);
  });

  it("clamps widths beyond the grid", () => {
    const { region, notes } = place({ cols: 9 }, { cols: 2, rows: 1 }, []);
    expect(region.cols).toBe(4);
    expect(notes[0]).toMatch(/clamped/);
  });
});
