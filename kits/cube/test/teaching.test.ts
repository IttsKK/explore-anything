import { describe, expect, it, vi } from "vitest";
import { applyMoves, holdFor, SOLVED } from "../src/model/cube.ts";

const CUBE = applyMoves(SOLVED, [...holdFor(SOLVED, "D", "F"), "R", "U", "F"]);
// Only what it remembers is looked at here, so the runes can be plain values.
vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
const { Teaching } = await import("../src/guide/teaching.svelte.ts");
/** One lesson, and what it has kept. */
function open() {
  const kept: { led: string[] } = { led: [] };
  return { kept, t: new Teaching(() => kept.led, (led) => { kept.led = led; }) };
}

describe("which stages have been shown", () => {
  it("counts once it's been shown, or skipped", () => {
    const { t } = open();
    t.start("White cross", undefined, CUBE);
    t.end(undefined);
    expect(t.knows("White cross")).toBe(true);
  });
  it("starts again in another lesson", () => {
    const first = open();
    first.t.start("White cross", undefined, undefined);
    first.t.end(undefined);
    expect(first.t.knows("White cross")).toBe(true);
    expect(open().t.knows("White cross")).toBe(false);
  });
});
