import { describe, expect, it, vi } from "vitest";
import { applyMoves, holdFor, SOLVED } from "../src/model/cube.ts";
import type { Task } from "../src/model/task.ts";

const CUBE = applyMoves(SOLVED, [...holdFor(SOLVED, "D", "F"), "R", "U", "F"]);
const TASK = { title: "White and green edge", say: "", find: [["U", "F"]] } as unknown as Task;
// Only what it remembers is looked at here, so the runes can be plain values.
vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
const { Teaching } = await import("../src/guide/teaching.svelte.ts");
/** One lesson, and what it has kept. */
function open() {
  const kept: { led: string[] } = { led: [] };
  return { kept, t: new Teaching(() => kept.led, (led) => { kept.led = led; }) };
}

describe("which stages have been shown", () => {
  it("counts once the first piece has been done together, not when it's only been shown", () => {
    const { t, kept } = open();
    t.start("White cross", undefined, CUBE, TASK);
    t.end(undefined, t.example);
    t.lead(true);
    expect(t.knows("White cross")).toBe(false);
    t.lead(false);
    expect(kept.led).toEqual(["White cross"]);
  });
  it("counts when they say they know it", () => {
    const { t } = open();
    t.start("White cross", undefined, CUBE, TASK);
    t.end(undefined);
    expect(t.knows("White cross")).toBe(true);
  });
  it("starts again in another lesson", () => {
    const first = open();
    first.t.start("White cross", undefined, undefined, TASK);
    first.t.end(undefined);
    expect(first.t.knows("White cross")).toBe(true);
    expect(open().t.knows("White cross")).toBe(false);
  });
});
