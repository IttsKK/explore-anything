import type { StepDraft as StepInput } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { addChapter, addSteps, buildStage, chapterOf, chapterPlan, chaptersOf, checkEstimate, countAttempt, createWorkspace, digest, fromDocument, goalMet, goalNear, isDone, markMet, modelOf, pickOption, snapValues, toDocument, writeStep } from "../src/index.ts";
import { registry, testKit } from "./fixture.ts";
import { issues } from "./helpers.ts";

const first: StepInput = {
  text: "Turn the dial to {p}.",
  controls: ["p"],
  changes: [
    { do: "define", values: { p: { value: 2, min: 0, max: 10, format: "0.0" } }, formulas: { double: "2*p" } },
    { do: "add", items: [{ id: "a", kind: "test.dial", state: { value: { "=": "p" } }, display: {} }] },
  ],
};
const goal: StepInput = {
  text: "Now double it.",
  controls: ["p"],
  task: { type: "goal", prompt: "Make double reach 16.", reach: { of: "double", to: 16, within: 0.5 }, snap: { p: 8 }, feedback: "Right: {double}." },
  changes: [{ do: "set", values: { p: 1 } }],
};
const question: StepInput = {
  text: "Which is bigger?",
  task: {
    type: "choice",
    prompt: "At p = 3, which is bigger?",
    options: [
      { label: "p", shows: [{ do: "set", values: { p: 3 } }] },
      { label: "double", correct: true },
    ],
  },
  changes: [{ do: "update", patches: [{ id: "a", state: { label: "pick" } }] }],
};

const lesson = () => {
  let ws = createWorkspace("Doubling", ["Meet p", "Double it", "Check"]);
  for (const [id, input] of [["s1", first], ["s2", goal], ["s3", question]] as const) ws = writeStep(ws, id, input, registry).workspace;
  return ws;
};

describe("a lesson", () => {
  it("starts as a plan, with each step written into it", () => {
    const ws = createWorkspace("Doubling", ["Meet p", "Double it"]);
    expect(ws.plan.map((p) => p.id)).toEqual(["s1", "s2"]);
    const { workspace, updated } = writeStep(ws, "s1", first, registry);
    expect(updated).toBe(false);
    expect(workspace.steps.s1).toMatchObject({ title: "Meet p", controls: ["p"], revision: 0 });
  });

  it("rebuilds the visual at any step from the steps up to it", () => {
    const ws = lesson();
    expect(buildStage(ws, "s1", registry).items[0]!.state.value).toBe(2);
    expect(buildStage(ws, "s2", registry).items[0]!.state.value).toBe(1);
    expect(buildStage(ws, "s3", registry).items[0]!.state).toMatchObject({ value: 1, label: "pick" });
  });

  it("marks rewrites as updated and clears progress made on the old version", () => {
    let ws = lesson();
    ws = markMet(ws, "s2");
    expect(isDone(ws, "s2")).toBe(true);
    const out = writeStep(ws, "s2", { ...goal, title: "Double it again" }, registry);
    expect(out.updated).toBe(true);
    expect(out.workspace.steps.s2!.revision).toBe(1);
    expect(out.workspace.plan[1]!.title).toBe("Double it again");
    expect(isDone(out.workspace, "s2")).toBe(false);
  });

  it("won't let a rewrite break a later step", () => {
    const ws = lesson();
    const without = { ...first, changes: [first.changes![0]!] };
    expect(issues(() => writeStep(ws, "s1", without, registry))).toMatch(/Step 3 \("Check"\) would stop working/);
  });

  it("inserts follow-up steps after the learner's step", () => {
    const { workspace, ids } = addSteps({ ...lesson(), at: "s2" }, ["Go further"]);
    expect(ids).toEqual(["s4"]);
    expect(workspace.plan.map((p) => p.id)).toEqual(["s1", "s2", "s4", "s3"]);
    expect(workspace.plan[2]).toMatchObject({ added: true, chapter: "c1" });
  });
});

describe("chapters", () => {
  it("starts with one chapter named after the lesson", () => {
    const ws = lesson();
    expect(chaptersOf(ws)).toEqual([{ id: "c1", title: "Doubling" }]);
    expect(chapterPlan(ws, "c1").map((p) => p.id)).toEqual(["s1", "s2", "s3"]);
  });

  it("adds a chapter at the end that builds on the same visual", () => {
    const { workspace, chapter, ids } = addChapter(lesson(), "Tripling", ["Meet 3p", "Check"]);
    expect(chapter).toBe("c2");
    expect(ids).toEqual(["s4", "s5"]);
    expect(chapterPlan(workspace, "c2").map((p) => p.title)).toEqual(["Meet 3p", "Check"]);
    expect(chapterOf(workspace, "s4").title).toBe("Tripling");
    const ws = writeStep(workspace, "s4", { text: "Now triple.", changes: [{ do: "set", values: { p: 3 } }] }, registry).workspace;
    expect(buildStage(ws, "s4", registry).items[0]!.state).toMatchObject({ label: "pick" });
  });

  it("gives lessons saved before chapters one, and keeps their steps in it", () => {
    const old = { ...lesson(), chapters: undefined, plan: lesson().plan.map(({ chapter: _, ...p }) => p) };
    expect(chapterOf(old, "s2").id).toBe("c1");
    const { workspace } = addChapter(old, "More", ["Next"]);
    expect(chapterPlan(workspace, "c1").map((p) => p.id)).toEqual(["s1", "s2", "s3"]);
    expect(chaptersOf(workspace).map((c) => c.title)).toEqual(["Doubling", "More"]);
  });

  it("tells the AI the chapters once there's more than one", () => {
    expect(digest(lesson(), {}).digest.at.chapter).toBeUndefined();
    const { workspace } = addChapter(lesson(), "Tripling", ["Meet 3p"]);
    const d = digest({ ...workspace, at: "s3" }, {}).digest;
    expect(d.at.chapter).toBe("Doubling");
    expect(d.plan.at(-1)).toEqual({ id: "s4", title: "Meet 3p", chapter: "Tripling" });
  });
});

describe("checks on every step", () => {
  const ws = () => writeStep(createWorkspace("T", ["One", "Two"]), "s1", first, registry).workspace;

  it("refuse goals that are out of reach or already met", () => {
    const far = { ...goal, task: { ...goal.task!, reach: { of: "double", to: 50, within: 0.5 } } } as StepInput;
    expect(issues(() => writeStep(ws(), "s2", far, registry))).toMatch(/can't be reached by moving p/);
    const met = { ...goal, changes: [{ do: "set", values: { p: 8 } }] } as StepInput;
    expect(issues(() => writeStep(ws(), "s2", met, registry))).toMatch(/already met/);
    const stuck = { ...goal, controls: [] };
    expect(writeStep(ws(), "s2", stuck, registry).workspace.steps.s2).toBeDefined(); // the dial is tied to p, so it can be dragged
  });

  it("need exactly one right answer and names that exist", () => {
    const two = { ...question, task: { ...question.task!, options: [{ label: "a", correct: true }, { label: "b", correct: true }] } } as StepInput;
    expect(issues(() => writeStep(ws(), "s2", two, registry))).toMatch(/exactly one option correct \(2 are\)/);
    expect(issues(() => writeStep(ws(), "s2", { text: "See {nope}." }, registry))).toMatch(/\{nope\}: "nope" isn't defined/);
    expect(issues(() => writeStep(ws(), "s2", { text: "Hi.", controls: ["double"] }, registry))).toMatch(/it's a formula/);
  });

  it("warn when the visual stands still, wrong answers say nothing, or numbers should be live", () => {
    const still = writeStep(ws(), "s2", { text: "Here double is 4.", controls: ["p"] }, registry);
    expect(still.warnings.join("\n")).toMatch(/doesn't change the visual/);
    // Small whole numbers and written math are left alone; a number that's clearly a reading isn't.
    expect(still.warnings.join("\n")).not.toMatch(/current value/);
    const reading = writeStep(ws(), "s2", { text: "Here double is 14.", controls: ["p"], changes: [{ do: "set", values: { p: 7 } }] }, registry);
    expect(reading.warnings.join("\n")).toMatch(/"14" is the current value of double/);
    const quiet = { ...question, task: { ...question.task!, options: [{ label: "p" }, { label: "double", correct: true }] } } as StepInput;
    expect(writeStep(ws(), "s2", quiet, registry).warnings.join("\n")).toMatch(/1 wrong answer doesn't change the visual/);
  });

  it("warn when a prediction's text sends the learner to controls that wait for the answer", () => {
    const predict = (text: string) => ({ text, controls: ["p"], changes: [{ do: "set", values: { p: 3 } }], task: { type: "predict", prompt: "Bigger or smaller?", options: [{ label: "Bigger", correct: true }, { label: "Smaller" }] } }) as StepInput;
    expect(writeStep(ws(), "s2", predict("Drag p and watch double."), registry).warnings.join("\n")).toMatch(/"Drag" asks for the controls/);
    expect(writeStep(ws(), "s2", predict("Predict first, then drag p to check."), registry).warnings.join("\n")).not.toMatch(/asks for the controls/);
  });

  it("warn when a step won't fit beside the visual without scrolling", () => {
    const options = ["It gets a lot bigger, because more of it", "It stays about the same as before", "It gets smaller, since less of it is left"].map((label, i) => ({ label, correct: i === 0 }));
    const step = (text: string) => ({ text, controls: ["p"], changes: [{ do: "set", values: { p: 3 } }], task: { type: "predict", prompt: "What happens to double when p goes up by one?", options } }) as StepInput;
    const para = "This paragraph explains the same idea again in other words so it runs on. ".repeat(2).trim();
    expect(writeStep(ws(), "s2", step(`${para}\n\n${para}`), registry).warnings.join("\n")).toMatch(/too long for the window/);
    // Well over: refused, since the task would sit below the fold.
    expect(issues(() => writeStep(ws(), "s2", step(`${para}\n\n${para} ${para}`.slice(0, 415)), registry))).toMatch(/lines too long for the window/);
    expect(writeStep(ws(), "s2", step("Predict, then drag p to check."), registry).warnings.join("\n")).not.toMatch(/too long/);
  });

  it("warn when a goal asks for the highest but checks a threshold", () => {
    const step = (prompt: string) => ({ text: "Push it.", controls: ["p"], changes: [{ do: "set", values: { p: 1 } }], task: { type: "goal", prompt, when: "double > 15" } }) as StepInput;
    expect(writeStep(ws(), "s2", step("Make double the highest it can be."), registry).warnings.join("\n")).toMatch(/asks for the highest/);
    expect(writeStep(ws(), "s2", step("Make double more than 15."), registry).warnings.join("\n")).not.toMatch(/asks for the/);
  });

  it("warn when text repeats the unit a live number already shows", () => {
    const step = (text: string) => ({ text, changes: [{ do: "define", values: { amps: { value: 1, min: 0, max: 5, format: "0.00 'A'" } } }] }) as StepInput;
    expect(writeStep(ws(), "s2", step("It draws {amps} A now."), registry).warnings.join("\n")).toMatch(/reads "1.00 A A"/);
    expect(writeStep(ws(), "s2", step("It draws {amps} now, about {amps*2} amps."), registry).warnings.join("\n")).not.toMatch(/already shows its unit/);
  });

  it("detects a repeated degree sign while preserving the temperature scale", () => {
    const step = (text: string) => ({ text, changes: [{ do: "define", values: { temp: { value: 75, min: 0, max: 100, format: "0.0°" } } }] }) as StepInput;
    for (const scale of ["F", "C"]) {
      const check = (suffix: string) => writeStep(ws(), "s2", step("Air at {temp}" + suffix + "."), registry).warnings.join("\n");
      expect(check("°" + scale)).toContain("75.0°°" + scale);
      expect(check(scale)).not.toContain("already shows degrees");
    }
  });

  it("warn when a reveal plays real time past the limit, so it would be sped up", () => {
    const step = (play: { seconds?: number }, to: number) =>
      ({
        text: "Predict, then watch.",
        controls: ["p"],
        changes: [{ do: "define", values: { t: { value: 0, min: 0, max: 20, play } } }, { do: "set", values: { p: 3 } }],
        task: { type: "predict", prompt: "Bigger or smaller?", options: [{ label: "Bigger", correct: true }, { label: "Smaller", shows: [{ do: "set", values: { p: 1 } }] }], reveal: [{ do: "set", values: { t: to } }] },
      }) as StepInput;
    expect(writeStep(ws(), "s2", step({}, 10), registry).warnings.join("\n")).toMatch(/task.reveal: playing t to 10 takes 10.0 s/);
    expect(writeStep(ws(), "s2", step({}, 4), registry).warnings.join("\n")).not.toMatch(/playing t/);
    expect(writeStep(ws(), "s2", step({ seconds: 20 }, 10), registry).warnings.join("\n")).not.toMatch(/playing t/);
  });
});

describe("tasks", () => {
  it("retry questions until right, and keep predictions final", () => {
    let ws = lesson();
    const model = modelOf(buildStage(ws, "s3", registry));
    const scope = model.evaluate();
    let pick = pickOption(ws, "s3", 0, scope, model);
    expect(pick.correct).toBe(false);
    pick = pickOption(pick.workspace, "s3", 1, scope, model);
    ws = pick.workspace;
    expect(ws.tasks.s3).toMatchObject({ done: true, attempts: 2, picked: [0, 1] });
    expect(pickOption(ws, "s3", 0, scope, model).counted).toBe(false);
    expect(ws.activity.at(-1)!.summary).toBe('Chose "double" for "At p = 3, which is bigger?": right (attempt 2).');
  });

  it("meet reach goals close to the target, or when something moving passes over it, then snap", () => {
    const ws = lesson();
    const task = ws.steps.s2!.task!;
    if (task.type !== "goal") throw new Error();
    const model = modelOf(buildStage(ws, "s2", registry));
    const none = () => undefined;
    expect(goalMet(task, model.evaluate({ p: 7 }), model, none)).toEqual({ met: false, miss: -2 });
    expect(goalMet(task, model.evaluate({ p: 8.1 }), model, none).met).toBe(true);
    expect(goalMet(task, model.evaluate({ p: 9.5 }), model, none, -2).met).toBe(true);
    expect(snapValues(task, model.evaluate(), model)).toEqual({ p: 8 });
    // Without its own snap, a goal steered by one control lands that control exactly on the target.
    const { snap: _, ...bare } = task;
    expect(snapValues({ ...bare, reach: { of: "double", to: 15.3, within: 0.5 } }, model.evaluate({ p: 7.6 }), model, ["p"]).p).toBeCloseTo(7.65, 6);
    // A smooth slider let go a hair from the answer counts; one let go well past it doesn't.
    const fine = { ...bare, reach: { of: "double", to: 15.3, within: 0 } };
    expect(goalNear(fine, model.evaluate({ p: 7.66 }), model, ["p"])).toBe(true);
    expect(goalNear(fine, model.evaluate({ p: 9.5 }), model, ["p"])).toBe(false);
  });

  it("count adjustments toward a goal", () => {
    let ws = countAttempt(countAttempt(lesson(), "s2"), "s2");
    ws = markMet(ws, "s2");
    expect(ws.tasks.s2).toMatchObject({ done: true, attempts: 2 });
    expect(ws.activity.at(-1)!.summary).toMatch(/after 2 adjustments/);
  });
});

describe("digest", () => {
  it("reports where they are, what changed since the last read and their tasks", () => {
    let ws = { ...lesson(), at: "s2" };
    ws = digest(ws, { p: 1 }).workspace;
    ws = markMet(countAttempt(ws, "s2"), "s2");
    const { digest: d, workspace } = digest(ws, { p: 8 });
    expect(d.at).toEqual({ step: "s2", number: 2, of: 3, title: "Double it", done: true });
    expect(d.changes).toEqual({ p: { from: 1, to: 8 } });
    expect(d.tasks).toEqual([{ step: "s2", type: "goal", prompt: "Make double reach 16.", done: true, attempts: 1 }]);
    expect(d.events).toHaveLength(1);
    expect(digest(workspace, { p: 8 }).digest.events).toHaveLength(0);
  });
});

describe("documents", () => {
  it("round-trip with format and kit versions, and refuse the old free-board format", () => {
    const ws = lesson();
    const doc = toDocument(ws, [testKit]);
    expect(doc).toMatchObject({ format: "exa.workspace", version: 2, kits: { test: "0.0.0" } });
    expect(fromDocument(JSON.parse(JSON.stringify(doc)))).toEqual(ws);
    expect(() => fromDocument({ ...doc, version: 1 })).toThrow(/No migration/);
  });
});

describe("an estimate", () => {
  const estimate: StepInput = {
    text: "Guess before you look.",
    controls: ["g"],
    task: { type: "estimate", prompt: "What will double be?", guess: "g", answer: "double", within: 1, reveal: [{ do: "set", values: { p: "g / 2" } }] },
    changes: [{ do: "define", values: { g: { value: 0, min: 0, max: 20, format: "0" } } }],
  };
  const withEstimate = () => {
    let ws = createWorkspace("Doubling", ["Meet p", "Guess"]);
    ws = writeStep(ws, "s1", first, registry).workspace;
    return writeStep(ws, "s2", estimate, registry).workspace;
  };

  it("checks a guess once, close or not, and tells the AI both numbers", () => {
    const ws = withEstimate();
    const model = modelOf(buildStage(ws, "s2", registry));
    const out = checkEstimate(ws, "s2", model.evaluate({ p: 2, g: 4.5 }), model);
    expect(out).toMatchObject({ guess: 4.5, answer: 4, close: true, counted: true });
    expect(isDone(out.workspace, "s2")).toBe(true);
    expect(checkEstimate(out.workspace, "s2", model.evaluate({ p: 2, g: 9 }), model).counted).toBe(false);
    expect(digest(out.workspace, {}).digest.tasks.find((t) => t.step === "s2")).toMatchObject({ type: "estimate", guess: 4.5, answer: 4 });
  });

  it("refuses a guess the learner can't set, or an answer out of its reach", () => {
    let ws = createWorkspace("Doubling", ["Meet p", "Guess"]);
    ws = writeStep(ws, "s1", first, registry).workspace;
    expect(issues(() => writeStep(ws, "s2", { ...estimate, controls: [] }, registry))).toContain("can't set g");
    const far = { ...estimate, task: { ...estimate.task!, answer: "double * 20" } } as StepInput;
    expect(issues(() => writeStep(ws, "s2", far, registry))).toContain("no guess can reach it");
  });

  it("warns when doing nothing would already count as right", () => {
    let ws = createWorkspace("Doubling", ["Meet p", "Guess"]);
    ws = writeStep(ws, "s1", first, registry).workspace;
    const lazy = { ...estimate, changes: [{ do: "define", values: { g: { value: 4, min: 0, max: 20 } } }] } as StepInput;
    expect(writeStep(ws, "s2", lazy, registry).warnings).toContainEqual(expect.stringContaining("doing nothing counts as right"));
  });
});

describe("setting values", () => {
  it("takes expressions over the values before, and refuses ones out of range", () => {
    let ws = createWorkspace("Doubling", ["Meet p", "Move it"]);
    ws = writeStep(ws, "s1", first, registry).workspace;
    ws = writeStep(ws, "s2", { text: "Moved.", changes: [{ do: "set", values: { p: "double + 1" } }] }, registry).workspace;
    expect(buildStage(ws, "s2", registry).values.p!.value).toBe(5);
    expect(issues(() => writeStep(ws, "s2", { text: "Too far.", changes: [{ do: "set", values: { p: "double * 9" } }] }, registry))).toContain("outside its range");
  });
});

it("detects repeated interactions even when a set writes the original value", () => {
  const start = writeStep(createWorkspace("Dial",["Start","Next"]),"s1",first,registry).workspace;
  const change = (p:number) => writeStep(start,"s2",{
    text:"Try the dial again.", controls:["p"],
    changes:[{do:"set",values:{p}}]
  },registry).warnings.join(" ");
  expect(change(2)).toContain("visual or the controls");
  expect(change(6)).not.toContain("visual or the controls");
});
