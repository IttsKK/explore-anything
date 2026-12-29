import { Registry, createWorkspace, stageBefore, writeStep } from "@explore/engine";
import type { StepInput } from "@explore/protocol";
import { expect, it } from "vitest";
import { builtInKits } from "../src/kits.ts";
import { expandLive, guardLoops, Live, type LiveDrafts } from "../src/live-code.ts";
import { seats } from "./seats.mjs";

const run = (code: string) => {
  let ticks = 0;
  const value = new Function("__tick", code)(() => { if (++ticks > 5000) throw new Error("endless"); });
  return { value, ticks };
};

it("guards every kind of loop without changing what it does", () => {
  const code = `let n = 0;
for (let i = 0; i < 3; i++) for (const x of [1, 2]) n += x;
while (n < 20) n++;
do n--; while (n > 15);
for (const k in {a: 1}) { n += 1 }
if (n) for (;;) { if (++n > 40) break }
return n;`;
  const out = run(guardLoops(code).code);
  expect(out.value).toBe(new Function(code)());
  expect(out.ticks).toBeGreaterThan(20);
  expect(() => run(guardLoops("while (true) {}").code)).toThrow("endless");
});

it("says where code doesn't parse", () => {
  expect(() => guardLoops("const a = 1;\nconst b = ;")).toThrow(/doesn't parse[\s\S]*const b = ;/);
  expect(guardLoops("setInterval(() => {}, 10)").warnings[0]).toContain("exa.loop");
});

const draft = (text = "Press Send.") => ({ text }) as StepInput;

it("turns a scene into a step the engine accepts", () => {
  const out = expandLive(Live.parse(seats.live), draft(), new Map(), "k");
  expect(out.content.controls).toEqual(["fans"]);
  expect(out.content.readouts?.[0]).toMatchObject({ of: "left", label: "Turned away" });
  const registry = new Registry([...builtInKits]);
  const ws = createWorkspace("T", ["One", "Two"]);
  const first = writeStep(ws, "s1", out.content, registry, true);
  const stage = stageBefore(first.workspace, "s2", registry);
  expect(stage.items[0]?.state).toMatchObject({ params: { fans: 14 }, ranges: { fans: { min: 2, max: 36, step: 1 } } });
});

it("keeps hidden values off screen and whole", () => {
  const live = Live.parse({ code: "exa.on('stage', () => {})", vary: { stage: { value: 1, min: 1, max: 3, hidden: true }, speed: { value: 2, min: 0, max: 9, label: "Speed" } }, measure: { hits: { hidden: true } } });
  const { content } = expandLive(live, draft(), new Map(), "k");
  expect(content.controls).toEqual(["speed"]);
  expect(content.readouts).toEqual([]);
  const define = content.changes?.find((c) => c.do === "define");
  expect(define?.do === "define" && define.values?.stage?.step).toBe(1);
});

it("fixes the last code with an edit, even after it was refused", () => {
  const drafts: LiveDrafts = new Map();
  expandLive(Live.parse({ code: "const r = 5; exa.circle({r})", vary: { a: { value: 1, min: 0, max: 2 } } }), draft(), drafts, "k");
  const out = expandLive(Live.parse({ edits: [{ old: "r = 5", new: "r = 9" }] }), draft(), drafts, "k");
  expect(JSON.stringify(out.content.changes)).toContain("r = 9");
  expect(out.content.controls).toEqual(["a"]);
  expect(() => expandLive(Live.parse({ edits: [{ old: "nope", new: "" }] }), draft(), drafts, "k")).toThrow("occurs 0 times");
  expect(() => expandLive(Live.parse({ edits: [{ old: "a", new: "" }] }), draft(), drafts, "other")).toThrow("No code sent yet");
});

it("changes a scene that's already there instead of adding it twice", () => {
  const drafts: LiveDrafts = new Map();
  const registry = new Registry([...builtInKits]);
  const first = expandLive(Live.parse({ code: "exa.out({hits: exa.v.speed})", vary: { speed: { value: 2, min: 0, max: 9 }, stage: { value: 1, min: 1, max: 3 } }, measure: { hits: { label: "Hits" } } }), draft(), drafts, "k", "s1");
  // A stage nobody labelled is a mode, not a slider.
  expect(first.content.controls).toEqual(["speed"]);
  const next = expandLive(Live.parse({ edits: [{ old: "exa.v.speed", new: "exa.v.speed * exa.v.wind" }], vary: { wind: { value: 1, min: 0, max: 2, label: "Wind" } } }), draft("Now add wind."), drafts, "k", "s2");
  let ws = writeStep(createWorkspace("T", ["One", "Two", "Three"]), "s1", first.content, registry, true).workspace;
  ws = writeStep(ws, "s2", next.content, registry, true).workspace;
  const stage = stageBefore(ws, "s3", registry);
  expect(stage.items).toHaveLength(1);
  expect(stage.bindings).toHaveLength(1);
  expect(stage.items[0]?.state).toMatchObject({ code: "exa.out({hits: exa.v.speed * exa.v.wind})", params: { speed: 2, stage: 1, wind: 1 } });
  // Fixing the first step still starts from the first step's code.
  const fixed = expandLive(Live.parse({ edits: [{ old: "exa.v.speed", new: "1" }] }), draft(), drafts, "k", "s1");
  expect(JSON.stringify(fixed.content.changes)).not.toContain("wind");
});

it("leaves out a slider the new picture's code never reads", () => {
  const drafts: LiveDrafts = new Map();
  expandLive(Live.parse({ code: "exa.on('sugar', draw)", vary: { sugar: { value: 100, min: 70, max: 400 } } }), draft(), drafts, "k", "s1");
  const next = expandLive(Live.parse({ code: "exa.on('water', draw)", vary: { water: { value: 5, min: 0, max: 9 } } }), draft(), drafts, "k", "s2");
  expect(next.content.controls).toEqual(["water"]);
  // A scene that goes through every value reads them all.
  const all = expandLive(Live.parse({ code: "for (const v of Object.values(exa.v)) draw(v)", vary: { water: { value: 5, min: 0, max: 9 } } }), draft(), drafts, "k", "s3");
  expect(all.content.controls).toEqual(["sugar", "water"]);
});

it("takes an edit sent twice, or spaced differently", () => {
  const drafts: LiveDrafts = new Map();
  expandLive(Live.parse({ code: "const r = 5;\n  exa.circle({ r });" }), draft(), drafts, "k");
  const edit = (old: string, next: string) => JSON.stringify(expandLive(Live.parse({ edits: [{ old, new: next }] }), draft(), drafts, "k").content.changes);
  expect(edit("r = 5", "r = 9")).toContain("r = 9");
  expect(edit("r = 5", "r = 9")).toContain("r = 9");
  expect(edit("const r = 9; exa.circle", "const r = 7; exa.circle")).toContain("r = 7");
});

it("shows two of many measurements unless the step chooses", () => {
  const live = Live.parse({ code: "exa.circle({x:9,y:9}); exa.out({a:1,b:2,c:3});", measure: { a: "A", b: "B", c: "C" } });
  const out = expandLive(live, draft(), new Map(), "k");
  expect(out.content.readouts?.map((r) => r.of)).toEqual(["a", "b"]);
  expect(out.warnings.join()).toContain("c left out");
  const chosen = expandLive(live, { ...draft(), readouts: ["a", "b", "c"].map((of) => ({ of, label: of })) } as StepInput, new Map(), "k");
  expect(chosen.content.readouts).toHaveLength(3);
  expect(chosen.warnings).toEqual([]);
});
