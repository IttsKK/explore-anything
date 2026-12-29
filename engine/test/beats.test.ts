import { Beat, BEAT_LEAD, BEAT_GAP, StepInput, beatsLength, defineComponent, defineKit, timeBeats, type StepDraft } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Registry, beatsPlay, checkBeats, createWorkspace, markViewed, resolveBeat, startOver, writeStep, applyChanges, emptyStage } from "../src/index.ts";

/** A tiny chart: nodes that appear and highlight, links that also draw and flow. */
const chart = defineComponent({
  type: "chart",
  title: "Chart",
  goodFor: ["tests"],
  state: z.object({ nodes: z.array(z.object({ id: z.string() })).default([]), links: z.array(z.object({ id: z.string() })).default([]) }),
  display: z.object({}),
  size: { cols: 4, rows: 3 },
  minWidth: 200,
  properties: {},
  beats: {
    describe: "Nodes by id: appear, highlight. Links by id: draw, flow, highlight",
    parts: (s) => {
      const st = s as { nodes: { id: string }[]; links: { id: string }[] };
      return Object.fromEntries([...st.nodes.map((n) => [n.id, ["appear", "highlight"] as const]), ...st.links.map((l) => [l.id, ["draw", "flow", "highlight"] as const])]);
    },
  },
  example: {},
});
const registry = new Registry([defineKit({ id: "t", name: "T", goodFor: ["tests"], components: [chart] })]);

const setup: StepDraft["changes"] = [
  { do: "define", values: { temp: { value: 63, min: 20, max: 90 }, t: { value: 2, min: 0, max: 4, play: {} } }, formulas: { hot: "temp + 5" } },
  { do: "add", items: [{ id: "a", kind: "t.chart", state: { nodes: [{ id: "boiler" }, { id: "panel" }], links: [{ id: "supply" }] } }] },
];
const stage = applyChanges(emptyStage(), StepInput.parse({ text: "x", changes: setup }).changes!, registry).stage;
const check = (beats: z.input<typeof Beat>[]) => checkBeats(beats.map((b) => Beat.parse(b)), stage, registry);

describe("beats: schema and timing", () => {
  it("takes a short list on a step, and refuses unknown verbs", () => {
    expect(StepInput.safeParse({ text: "x", beats: [{ do: "appear", target: "boiler" }] }).success).toBe(true);
    expect(StepInput.safeParse({ text: "x", beats: [{ do: "explode", target: "boiler" }] }).success).toBe(false);
    expect(StepInput.safeParse({ text: "x", beats: [] }).success).toBe(false);
  });

  it("runs beats one after another, or together with 'with', or at a set time", () => {
    const t = timeBeats([
      { do: "appear", target: "a" },
      { do: "draw", target: "b" },
      { do: "highlight", target: "c", with: true },
      { do: "appear", target: "d", at: 0.1, for: 0.4 },
    ]);
    expect(t[0]!.start).toBeCloseTo(BEAT_LEAD);
    expect(t[1]!.start).toBeCloseTo(BEAT_LEAD + 0.5 + BEAT_GAP);
    expect(t[2]!.start).toBeCloseTo(t[1]!.start);
    expect(t[3]).toMatchObject({ start: 0.1, dur: 0.4 });
    expect(beatsLength(t)).toBeCloseTo(t[1]!.start + 0.9);
  });

  it("moves a played value in real time", () => {
    const [m] = timeBeats([{ do: "move", target: "t", from: 0 }], { t: { value: 2, min: 0, max: 4, play: { seconds: 4 } } });
    expect(m!.dur).toBeCloseTo(2);
  });
});

describe("beats: what they name", () => {
  it("finds components, parts (bare or item.part) and values", () => {
    expect(resolveBeat({ do: "appear", target: "a" }, stage, registry).kind).toBe("item");
    expect(resolveBeat({ do: "draw", target: "supply" }, stage, registry)).toMatchObject({ kind: "part", part: "supply" });
    expect(resolveBeat({ do: "draw", target: "a.supply" }, stage, registry)).toMatchObject({ kind: "part", part: "supply" });
    expect(resolveBeat({ do: "count", target: "temp" }, stage, registry)).toMatchObject({ kind: "value", name: "temp" });
  });

  it("refuses what isn't there, listing what is", () => {
    const { issues } = check([{ do: "appear", target: "boilr" }]);
    expect(issues[0]).toMatch(/nothing called "boilr"/);
    expect(issues[0]).toMatch(/boiler, panel, supply/);
    expect(issues[0]).toMatch(/values for count and move: temp, t/);
  });

  it("refuses counting a formula, a value outside its range, and a value that can't appear", () => {
    expect(check([{ do: "count", target: "hot" }]).issues[0]).toMatch(/formula/);
    expect(check([{ do: "count", target: "temp", from: 200 }]).issues[0]).toMatch(/outside temp's range/);
    expect(check([{ do: "appear", target: "temp" }]).issues[0]).toMatch(/can only count or move/);
  });

  it("warns when a part can't do a verb, and says what it can", () => {
    const { issues, warnings } = check([{ do: "flow", target: "boiler" }]);
    expect(issues).toEqual([]);
    expect(warnings[0]).toMatch(/boiler \(in a\) can't flow, so it will simply appear\. It can: appear, highlight/);
  });

  it("warns when the script runs long", () => {
    const long = Array.from({ length: 6 }, () => ({ do: "count" as const, target: "temp", from: 20, for: 1.2 }));
    expect(check(long).warnings.join()).toMatch(/they run 8\.\d s/);
    expect(check([{ do: "appear", target: "boiler" }, { do: "draw", target: "supply" }, { do: "count", target: "temp", from: 20 }]).warnings).toEqual([]);
  });
});

describe("beats: on a step", () => {
  const draft: StepDraft = { text: "Water heats up.", changes: setup, beats: [{ do: "appear", target: "boiler" }, { do: "draw", target: "supply" }] };

  it("are kept on the written step and checked against its stage", () => {
    const ws = createWorkspace("L", ["One"]);
    const out = writeStep(ws, "s1", draft, registry);
    expect(out.step.beats).toHaveLength(2);
    expect(() => writeStep(ws, "s1", { ...draft, beats: [{ do: "draw", target: "pipe" }] }, registry)).toThrow(/can't be shown/);
  });

  it("play the first time a step is seen; going back or reopening shows the end", () => {
    let ws = writeStep(createWorkspace("L", ["One", "Two"]), "s1", draft, registry).workspace;
    expect(beatsPlay(ws, "s1")).toBe(true);
    ws = markViewed(ws, "s1");
    expect(beatsPlay(ws, "s1")).toBe(false);
    // A rewrite plays again; so does starting the lesson over.
    const rewritten = writeStep(ws, "s1", { ...draft, text: "Water heats up fast." }, registry).workspace;
    expect(beatsPlay(rewritten, "s1")).toBe(true);
    expect(beatsPlay(startOver(ws), "s1")).toBe(true);
  });

  it("a step with only beats still counts as changing the visual", () => {
    const ws = writeStep(createWorkspace("L", ["One", "Two"]), "s1", draft, registry).workspace;
    const out = writeStep(ws, "s2", { text: "Look at the pipe.", beats: [{ do: "highlight", target: "supply" }] }, registry);
    expect(out.warnings.join()).not.toMatch(/doesn't change the visual/);
  });
});
