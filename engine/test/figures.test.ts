import type { StepDraft } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { addChapter, addSteps, createWorkspace, digest, fromDocument, toDocument, writeStep } from "../src/index.ts";
import { registry } from "./fixture.ts";
import { issues } from "./helpers.ts";

const figure: StepDraft = {
  text: "The dial reads {p}. Turn it to see the needle follow.",
  controls: ["p"],
  notes: [{ text: "The needle points at {p}." }],
  changes: [
    { do: "define", values: { p: { value: 2, min: 0, max: 10 } } },
    { do: "add", items: [{ id: "a", kind: "test.dial", state: { value: { "=": "p" } }, display: {} }] },
  ],
};
const second: StepDraft = { text: "Now it's labelled.", changes: [{ do: "update", patches: [{ id: "a", state: { label: "Speed" } }] }] };
const set = () => createWorkspace("Dials", ["Turn", "Label"], { figures: true });

describe("figures", () => {
  it("remember they are figures, saved and reopened", () => {
    const ws = writeStep(set(), "s1", figure, registry).workspace;
    expect(ws.figures).toBe(true);
    expect(fromDocument(JSON.parse(JSON.stringify(toDocument(ws, [])))).figures).toBe(true);
    expect(createWorkspace("Lesson", ["One"]).figures).toBeUndefined();
  });

  it("build on each other like steps, with no warnings for a short caption", () => {
    let ws = writeStep(set(), "s1", figure, registry).workspace;
    const out = writeStep(ws, "s2", second, registry);
    ws = out.workspace;
    expect(out.warnings).toEqual([]);
    expect(ws.steps.s2!.title).toBe("Label");
  });

  it("refuse a task", () => {
    const withTask: StepDraft = { ...figure, task: { type: "choice", prompt: "Which?", options: [{ label: "A", correct: true }, { label: "B" }] } };
    expect(issues(() => writeStep(set(), "s1", withTask, registry))).toMatch(/figures don't take tasks.*open_lesson without figures/s);
    // A lesson still takes one.
    expect(() => writeStep(createWorkspace("L", ["One"]), "s1", withTask, registry)).not.toThrow();
  });

  it("refuse a caption well over four short sentences, and warn when it runs long", () => {
    const long = "This caption goes on and on about the dial. ".repeat(9).trim();
    expect(issues(() => writeStep(set(), "s1", { ...figure, text: long }, registry))).toMatch(/caption is about \d+ characters/);
    const longish = "The dial's needle points at the number you set, and it follows every single turn as you move the slider below it, all the way round from the low end of the scale to the very top of it. " + "Then it does all of that once more, a little slower, so that you can see each of the marks it goes past on its way round, and only then, once it has gone the whole way round, stops.";
    const { warnings } = writeStep(set(), "s1", { ...figure, text: longish }, registry);
    expect(warnings.join("\n")).toMatch(/Keep it under 320/);
  });

  it("warn on a caption of several sentences or paragraphs", () => {
    const three = writeStep(set(), "s1", { ...figure, text: "It turns. It points. It reads {p}. It stops. It waits." }, registry).warnings;
    expect(three.join("\n")).toMatch(/5 sentences/);
    const two = writeStep(set(), "s1", { ...figure, text: "It turns.\n\nIt points." }, registry).warnings;
    expect(two.join("\n")).toMatch(/one paragraph/);
  });

  it("check the caption instead of the steps panel's rules", () => {
    const text = "It turns.\n\nIt points.\n\nIt reads.\n\nIt stops.";
    expect(issues(() => writeStep(createWorkspace("L", ["One"]), "s1", { ...figure, text }, registry))).toMatch(/one or two short paragraphs/);
    expect(writeStep(set(), "s1", { ...figure, text }, registry).warnings).toEqual(["text: a caption is one paragraph. Drop the blank line."]);
  });

  it("take more figures with add_steps, up to six, and refuse a chapter", () => {
    const ws = writeStep(set(), "s1", figure, registry).workspace;
    expect(addSteps(ws, ["Three"], "s2").ids).toEqual(["s3"]);
    expect(issues(() => addSteps(ws, ["3", "4", "5", "6", "7"], "s2"))).toMatch(/at most 6 figures/);
    expect(issues(() => addChapter(ws, "More", ["One"]))).toMatch(/add_chapter is for lessons.*add_steps/s);
    expect(issues(() => createWorkspace("Too many", ["1", "2", "3", "4", "5", "6", "7"], { figures: true }))).toMatch(/at most 6/);
  });

  it("tell the AI in read_activity that the window holds figures", () => {
    const ws = writeStep(set(), "s1", figure, registry).workspace;
    expect(digest(ws, {}).digest).toMatchObject({ figures: true, at: { step: "s1" } });
  });
});
