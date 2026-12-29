import { StepInput, defineComponent, defineKit, type LessonStep, type StepDraft } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Registry, applyChanges, emptyStage, modelOf, paceWarnings, wordCount } from "../src/index.ts";

/** A tiny chart whose nodes appear, so beats have parts to name. */
const chart = defineComponent({
  type: "chart",
  title: "Chart",
  goodFor: ["tests"],
  state: z.object({ nodes: z.array(z.object({ id: z.string() })).default([]), round: z.number().default(0) }),
  display: z.object({}),
  size: { cols: 4, rows: 3 },
  minWidth: 200,
  properties: {},
  beats: { describe: "Nodes by id: appear", parts: (s) => Object.fromEntries((s as { nodes: { id: string }[] }).nodes.map((n) => [n.id, ["appear"] as const])) },
  example: {},
});
const registry = new Registry([defineKit({ id: "t", name: "T", goodFor: ["tests"], components: [chart] })]);
const nodes = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id }));
// r: a tree's inserts, one round a second as the lesson paces them (14 rounds over 14 s).
const setup: StepDraft["changes"] = [
  { do: "define", values: { r: { value: 0, min: 0, max: 14, step: 1, play: { seconds: 14 } }, t: { value: 0, min: 0, max: 10, play: {} } } },
  { do: "add", items: [{ id: "x", kind: "t.chart", state: { nodes, round: { "=": "r" } } }] },
];

function pace(draft: Partial<StepDraft>): string[] {
  const input = StepInput.parse({ text: "x", ...draft, changes: setup });
  const stage = applyChanges(emptyStage(), input.changes!, registry).stage;
  const step = { id: "s1", title: "S", notes: [], controls: [], readouts: [], revision: 0, ...input } as LessonStep;
  return paceWarnings(step, stage, modelOf(stage));
}
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
const predict = (reveal: Record<string, number>) => ({
  type: "predict" as const,
  prompt: "Where does it end?",
  options: [
    { label: "Here", correct: true, feedback: "Yes." },
    { label: "There", feedback: "No.", shows: [{ do: "set" as const, values: { r: 1 } }] },
  ],
  reveal: [{ do: "set" as const, values: reveal }],
});

describe("reveal pace", () => {
  it("counts the words a learner reads, markup dropped and a live number as one", () => {
    expect(wordCount("The **pump** pushes {p} kPa, *then* stops.")).toBe(7);
  });

  it("flags beats in sequence that finish long before the words that explain them are read", () => {
    const quick = [{ do: "appear", target: "a", for: 0.2 }, { do: "appear", target: "b", for: 0.2 }] as const;
    expect(pace({ text: words(60), beats: [...quick] }).join()).toMatch(/built before the learner has read/);
    expect(pace({ text: words(8), beats: [...quick] })).toEqual([]);
    // All at once is an entrance, not a sequence.
    expect(pace({ text: words(60), beats: [{ do: "appear", target: "a" }] })).toEqual([]);
  });

  it("flags beats that keep a learner waiting long after a short text is read", () => {
    const slow = ["a", "b", "c", "d"].map((target) => ({ do: "appear" as const, target, for: 1 }));
    expect(pace({ text: words(5), beats: slow }).join()).toMatch(/waits on the picture/);
    expect(pace({ text: words(25), beats: slow })).toEqual([]);
  });

  it("flags things arriving faster than they can be followed one by one", () => {
    const rush = nodes.map((n, i) => ({ do: "appear" as const, target: n.id, at: 0.3 + i * 0.15, for: 0.2 }));
    expect(pace({ text: words(5), beats: rush }).join()).toMatch(/too quick to follow/);
  });

  it("flags a reveal squeezed through many rounds (structures: 13 inserts in 6 s)", () => {
    expect(pace({ task: predict({ r: 13 }) }).join()).toMatch(/task.reveal: playing r through 13 rounds takes 6.0 s \(squeezed from 13.0 s/);
    // One or two rounds at the lesson's own pace, or a few unsqueezed, are fine.
    expect(pace({ task: predict({ r: 2 }) })).toEqual([]);
    expect(pace({ task: predict({ r: 5 }) })).toEqual([]);
  });

  it("leaves real-time motion to the play limit (quality.ts), whatever its step", () => {
    expect(pace({ task: predict({ t: 10 }) })).toEqual([]);
  });
});
