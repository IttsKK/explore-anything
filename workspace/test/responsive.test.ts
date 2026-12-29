import { describe, expect, it } from "vitest";
import { MAX_INNER, layout, pictureWidth } from "../src/layout/responsive.ts";

const item = (id: string, col: number, row: number, cols: number, rows = 2, minWidth = 100) => ({ id, region: { col, row, cols, rows }, minWidth });

describe("responsive layout", () => {
  it("centres a narrow component that is alone in its rows", () => {
    const { boxes } = layout([item("a", 1, 1, 2)], 720);
    const a = boxes[0]!;
    expect(a.x + a.w / 2).toBeCloseTo(360, 0);
  });

  it("leaves side-by-side components where the grid put them", () => {
    const { boxes } = layout([item("a", 1, 1, 2), item("b", 3, 1, 2)], 720);
    expect(boxes[0]!.x).toBe(14);
    expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.w);
  });

  it("reflows to fewer columns when components would be too narrow", () => {
    const r = layout([item("a", 1, 1, 1, 2, 300), item("b", 2, 1, 1, 2, 300)], 720);
    expect(r.columns).toBe(2);
    expect(layout([item("a", 1, 1, 2, 2, 500)], 400).columns).toBe(1);
  });

  it("keeps rows tall enough to read in narrow windows", () => {
    const { boxes } = layout([item("a", 1, 1, 4, 2, 100)], 400);
    expect(boxes[0]!.h).toBeGreaterThanOrEqual(2 * 120);
  });

  it("caps the grid width and centres it in wide windows", () => {
    const { boxes } = layout([item("a", 1, 1, 4)], 2000);
    expect(boxes[0]!.w).toBe(MAX_INNER);
    expect(boxes[0]!.x).toBe((2000 - MAX_INNER) / 2);
  });
});

describe("filling the window", () => {
  it("lets a short layout grow to fill the available height", () => {
    const tall = layout([item("a", 1, 1, 4, 3)], 720, 500).boxes[0]!;
    const plain = layout([item("a", 1, 1, 4, 3)], 720).boxes[0]!;
    expect(tall.h).toBeGreaterThan(plain.h);
    expect(tall.y + tall.h).toBeLessThanOrEqual(500 - 14 + 0.5);
  });
});

describe("short content", () => {
  it("sits in the middle of a tall window", () => {
    const { boxes, height } = layout([item("a", 1, 1, 4, 1)], 720, 900);
    const b = boxes[0]!;
    expect(height).toBe(900);
    expect(Math.abs(b.y + b.h / 2 - 900 / 2)).toBeLessThan(12);
  });
});

describe("short windows", () => {
  it("shrink rows so a single graph fits instead of scrolling", () => {
    const { boxes, height } = layout([item("a", 1, 1, 4, 3)], 400, 260);
    expect(height).toBeLessThanOrEqual(260);
    expect(boxes[0]!.y + boxes[0]!.h).toBeLessThanOrEqual(260 - 14 + 0.5);
  });

  it("also fit when a narrow window reflows the grid", () => {
    // 3 of 4 columns would be under its minimum width here, so the grid reflows.
    const { boxes, columns, height } = layout([item("g", 1, 1, 3, 3, 300)], 400, 260);
    expect(columns).toBeLessThan(4);
    expect(height).toBeLessThanOrEqual(260);
    expect(boxes[0]!.y + boxes[0]!.h).toBeLessThanOrEqual(260 - 14 + 0.5);
  });

  it("stop shrinking at a legible floor and scroll past it", () => {
    const { boxes } = layout([item("a", 1, 1, 4, 3)], 400, 120);
    expect(boxes[0]!.h).toBeGreaterThanOrEqual(3 * 64 + 2 * 12);
  });

  it("give one tall item no higher a floor than three rows: rows given are a proportion, not things to read", () => {
    const three = layout([item("a", 1, 1, 4, 3)], 700, 120).boxes[0]!;
    for (const rows of [5, 8]) {
      expect(layout([item("a", 1, 1, 4, rows)], 700, 120).boxes[0]!.h).toBeCloseTo(three.h, 5);
      expect(layout([item("a", 1, 1, 4, rows)], 700, 260).height).toBeLessThanOrEqual(260);
    }
  });
});

describe("pictureWidth", () => {
  it("keeps the usual width until the window is tall, then grows to a limit", () => {
    expect(pictureWidth(500)).toBe(MAX_INNER);
    expect(pictureWidth(700)).toBe(1260);
    expect(pictureWidth(3000)).toBe(1480);
  });
});
