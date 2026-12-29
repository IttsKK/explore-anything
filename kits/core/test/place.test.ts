import { describe, expect, it } from "vitest";
import { around, placeLabels } from "../src/index.ts";

const box = { l: 100, t: 100, r: 140, b: 120 };

describe("placeLabels", () => {
  it("takes the preferred spot when it's clear", () => {
    const out = placeLabels([{ id: "a", w: 30, h: 12, spots: around(box, 30, 12) }]);
    expect(out.get("a")!.spot).toBe(0);
  });

  it("steps off a line running through the preferred spot", () => {
    const line: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 0, y: 88 }, { x: 300, y: 88 }];
    const out = placeLabels([{ id: "a", w: 30, h: 12, spots: around(box, 30, 12) }], { segments: [line] });
    expect(out.get("a")!.spot).not.toBe(0);
  });

  it("keeps two labels apart, the more important choosing first", () => {
    const spots = around(box, 30, 12);
    const out = placeLabels([
      { id: "minor", w: 30, h: 12, spots, priority: 2 },
      { id: "main", w: 30, h: 12, spots, priority: 0 },
    ]);
    expect(out.get("main")!.spot).toBe(0);
    expect(out.get("minor")!.spot).not.toBe(0);
  });

  it("keeps a label where it was unless something runs into it", () => {
    const spots = around(box, 30, 12);
    expect(placeLabels([{ id: "a", w: 30, h: 12, spots }], {}, { previous: new Map([["a", 2]]) }).get("a")!.spot).toBe(2);
  });

  it("keeps its spot while a line only grazes it, and when the layout shifts a few pixels", () => {
    const spots = around(box, 30, 12);
    // A line just catching the bottom corner of spot 2 (below the box): the label stays.
    const graze: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 132, y: 140 }, { x: 160, y: 140 }];
    expect(placeLabels([{ id: "a", w: 30, h: 12, spots }], { segments: [graze] }, { previous: new Map([["a", 2]]) }).get("a")!.spot).toBe(2);
    // Every spot a few pixels over, as the step text reflowing shifts the drawing.
    const shifted = around({ l: 103, t: 104, r: 143, b: 124 }, 30, 12);
    expect(placeLabels([{ id: "a", w: 30, h: 12, spots: shifted }], {}, { previous: new Map([["a", 5]]) }).get("a")!.spot).toBe(5);
  });

  it("forced off, moves to a clear spot near where it was, not its favourite across the drawing", () => {
    const spots = around(box, 30, 12);
    // A line right through spot 2 (below): spots 5 and 6 (below right and left) are nearer than 0 (above).
    const line: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 120, y: 120 }, { x: 120, y: 160 }];
    const spot = placeLabels([{ id: "a", w: 30, h: 12, spots }], { segments: [line] }, { previous: new Map([["a", 2]]) }).get("a")!.spot;
    expect([5, 6]).toContain(spot);
  });

  it("stays inside the frame, and hides an optional label with nowhere clear to go", () => {
    const bounds = { l: 0, t: 0, r: 200, b: 200 };
    const edge = placeLabels([{ id: "a", w: 40, h: 12, spots: [{ x: 195, y: 5 }] }], { bounds }).get("a")!;
    expect([edge.x, edge.y]).toEqual([180, 6]);
    const wall: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 0, y: 50 }, { x: 200, y: 50 }];
    expect(placeLabels([{ id: "b", w: 40, h: 12, spots: [{ x: 50, y: 50 }], optional: true }], { segments: [wall] }).get("b")!.hidden).toBe(true);
  });

  it("lets something passing by steer a fresh pick, but never move or hide a label", () => {
    const spots = around(box, 30, 12);
    // A flash right on the preferred spot (above the box).
    const flash = { x: 120, y: 88, r: 10 };
    expect(placeLabels([{ id: "a", w: 30, h: 12, spots }], { passing: { dots: [flash] } }).get("a")!.spot).not.toBe(0);
    const kept = placeLabels([{ id: "a", w: 30, h: 12, spots, optional: true }], { passing: { dots: [flash] } }, { previous: new Map([["a", 0]]) }).get("a")!;
    expect(kept).toMatchObject({ spot: 0, hidden: false });
    // The same thing staying put moves it.
    expect(placeLabels([{ id: "a", w: 30, h: 12, spots }], { dots: [flash] }, { previous: new Map([["a", 0]]) }).get("a")!.spot).not.toBe(0);
  });

  it("never takes a worse kind of spot to dodge something passing by", () => {
    // Every spot but the first is crossed by a line; the first has a flash on it.
    const spots = [{ x: 50, y: 50 }, { x: 150, y: 50 }];
    const line: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 100, y: 50 }, { x: 200, y: 50 }];
    const out = placeLabels([{ id: "a", w: 30, h: 12, spots, optional: true }], { segments: [line], passing: { dots: [{ x: 50, y: 50, r: 6 }] } });
    expect(out.get("a")).toMatchObject({ spot: 0, hidden: false });
  });
});
