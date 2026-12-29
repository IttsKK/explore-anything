import { describe, expect, it } from "vitest";
import { estimate } from "../src/chart/shapes.ts";
import { atOfY, elapsedAt, layoutSequence, partOf, ROOM, timing, yOfAt, yOfTime } from "../src/sequence/layout.ts";
import { moveSummary, sequenceModel } from "../src/sequence/model.ts";
import { sequence } from "../src/sequence/spec.ts";

const actors = [
  { id: "b", label: "Browser" },
  { id: "s", label: "Server" },
];
const state = (extra: Record<string, unknown> = {}) =>
  sequence.state.parse({
    actors,
    messages: [
      { from: "b", to: "s", label: "SYN", takes: 80 },
      { from: "s", to: "b", label: "SYN-ACK", takes: 80, style: "reply" },
      { from: "b", to: "b", label: "thinks", takes: 0 },
      { from: "b", to: "s", label: "GET", takes: 80 },
    ],
    ...extra,
  });
const lay = (takes: number[], span = 0, h = 500) => layoutSequence({ actors, takes, span, w: 600, h, measure: estimate });

describe("flow.sequence", () => {
  it("explains what's wrong in words", () => {
    const r = sequence.state.safeParse({ actors, messages: [{ from: "b", to: "x", label: "hi" }] });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.message).toBe('No actor "x"; actors are "b", "s"');
    expect(sequence.state.safeParse({ actors: [actors[0]], messages: [{ from: "b", to: "b", label: "hi" }] }).success).toBe(false);
  });

  it("times messages one after another", () => {
    const t = timing([80, 80, 0, 80]);
    expect(t.starts).toEqual([0, 80, 160, 160]);
    expect(t.total).toBe(240);
    expect(elapsedAt(1.5, t)).toBe(120);
    expect(elapsedAt(9, t)).toBe(240);
    expect(elapsedAt(-1, t)).toBe(0);
  });

  it("publishes where the playhead is", () => {
    const m = sequenceModel(state({ at: 1.5 }));
    expect(m.values).toEqual({ at: 1.5, delivered: 1, elapsed: 120, total: 240 });
    expect(sequenceModel(state({ at: 7 })).values.delivered).toBe(4);
    expect(moveSummary(state({ at: 1.5 }), m)).toBe("Moved to message 2 of 4 (SYN-ACK), 120 ms");
  });

  it("fits the total to the height, keeping room for messages that take no time", () => {
    const L = lay([80, 80, 0, 80]);
    expect(L.spans[2]).toBe(ROOM);
    expect(L.end).toBeCloseTo(L.bottom, 0);
    expect(L.spans[0]).toBeCloseTo(L.spans[1]!, 6);
    expect(L.padded).toBe(true);
  });

  it("slants arrows by how long they take, and leaves room for a mark past the end", () => {
    const L = lay([10, 100], 220);
    expect(L.drops[1]! / L.drops[0]!).toBeCloseTo(10, 6);
    expect(yOfTime(L, 220)).toBeCloseTo(L.bottom, 0);
    expect(yOfTime(L, 110)).toBeCloseTo(L.end, 6);
  });

  it("spaces untimed messages evenly", () => {
    const L = lay([0, 0, 0]);
    expect(L.k).toBe(0);
    expect(new Set(L.spans).size).toBe(1);
  });

  it("maps the playhead to a height and back", () => {
    const L = lay([80, 80, 0, 80]);
    for (const at of [0, 0.5, 1.25, 2.5, 3.9, 4]) expect(atOfY(L, yOfAt(L, at))).toBeCloseTo(at, 6);
    expect(yOfAt(L, 9)).toBe(L.end);
  });

  it("gives a long delay a steeper arrow while the axis holds", () => {
    // The view holds the axis at the longest time it's shown, so a shorter delay tilts less.
    const far = lay([150, 150], 300);
    const near = lay([20, 20], 300);
    expect(near.drops[0]!).toBeLessThan(far.drops[0]! / 5);
  });

  it("waits out the room above a quick arrow, then runs down it, and arrives whole", () => {
    const L = lay([2, 2], 400);
    expect(L.drops[0]!).toBeLessThan(ROOM);
    expect(partOf(L, 0, 0.3)).toBe(0);
    expect(partOf(L, 0, 0.99)).toBeGreaterThan(0.5);
    for (const at of [1, 1.0000001, 2, 5]) expect(partOf(L, 0, at)).toBe(1);
    expect(partOf(L, 1, 2)).toBe(1);
  });
});
