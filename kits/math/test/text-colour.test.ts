import { describe, expect, it } from "vitest";
import JXG from "jsxgraph";
import { createFrame } from "../src/shared/jsx/frame.ts";
import { label } from "../src/shared/jsx/scene.ts";
import type { Palette } from "../src/shared/jsx/palette.ts";

/**
 * Text on a board never eases its colour. JSXGraph sets a new label's colour a moment after
 * drawing it, under a CSS transition; a board rebuilt mid-drag (a market's ceiling starting or
 * stopping to bind, at $49–50) had every axis
 * number flash ink and fade back to muted over ~6 frames. scripts/labels.mjs checks it in a browser.
 */
describe("text colour on a rebuild", () => {
  it("text and labels have no colour transition by default", () => {
    expect((JXG.Options.text as { transitionDuration?: number }).transitionDuration).toBe(0);
    expect((JXG.Options.label as { transitionDuration?: number }).transitionDuration).toBe(0);
  });

  it("our label style turns it off too, whatever else it sets", () => {
    expect(label("exa-note", "#6c727e", 12).transitionDuration).toBe(0);
    expect(label("exa-note", "#6c727e", 12, { anchorX: "left" }).transitionDuration).toBe(0);
  });

  it("axis numbers and category names are drawn without one", () => {
    const made: { kind: string; attrs: Record<string, any> }[] = [];
    const ticks = { setAttribute: () => {} };
    const board = {
      unitX: 1,
      unitY: 1,
      on: () => {},
      create: (kind: string, _parents: unknown, attrs: Record<string, any>) => {
        made.push({ kind, attrs });
        return { defaultTicks: ticks };
      },
    } as unknown as JXG.Board;
    const p = { ink: "#1d2027", muted: "#6c727e", axis: "#b4b9c2", grid: "#e4e6ea", stroke1: 1 } as Palette;
    createFrame(board, p, { grid: true, axes: true, axisNumbers: true }, { x: [0, 600], y: [0, 70] }, undefined, {}, { x: ["A", "B"] });
    const labelled = made.flatMap(({ attrs }) => [attrs.ticks, attrs].filter((t) => t?.drawLabels && t.label));
    expect(labelled.length).toBeGreaterThanOrEqual(3);
    for (const t of labelled) expect(t.label.transitionDuration).toBe(0);
  });
});
