import type { StepDraft, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import {
  addChapter, chapterFinished, createWorkspace, hasProgress, isDone, isFinished, markViewed, pickOption, retryStep, startOver, wasUpdated, writeStep, EMPTY_SCOPE,
} from "../src/index.ts";
import { registry } from "./fixture.ts";

const plain = (text: string): StepDraft => ({ text, changes: [] });
const question = (text: string): StepDraft => ({
  text,
  changes: [],
  task: { type: "choice", prompt: "Which?", options: [{ label: "This", correct: true }, { label: "That" }] },
});

/** Three steps: a plain one, a question, and a plain one in a second chapter. */
const lesson = (): Workspace => {
  let ws = createWorkspace("Main", ["Look", "Answer"]);
  ws = writeStep(ws, "s1", plain("Look at this."), registry).workspace;
  ws = writeStep(ws, "s2", question("Now answer."), registry).workspace;
  ws = addChapter(ws, "More", ["Later"], "end").workspace;
  return writeStep(ws, "s3", plain("And this."), registry).workspace;
};
const answer = (ws: Workspace, id: string, option: number) => pickOption(ws, id, option, {}, EMPTY_SCOPE).workspace;

describe("Updated", () => {
  it("doesn't mark a step rewritten before the learner saw it", () => {
    // The AI fixes warnings on a step right after writing it: for the learner it's just new.
    const ws = writeStep(lesson(), "s1", plain("Look at this, fixed."), registry).workspace;
    expect(ws.steps.s1!.revision).toBe(1);
    expect(wasUpdated(ws, "s1")).toBe(false);
  });

  it("marks a step the learner had seen and that changed since", () => {
    const seen = markViewed(lesson(), "s1");
    const ws = writeStep(seen, "s1", plain("Look again."), registry).workspace;
    expect(wasUpdated(ws, "s1")).toBe(true);
    expect(wasUpdated(ws, "s2")).toBe(false);
  });

  it("clears once they've seen the new version", () => {
    const ws = writeStep(markViewed(lesson(), "s1"), "s1", plain("Look again."), registry).workspace;
    expect(wasUpdated(markViewed(ws, "s1"), "s1")).toBe(false);
  });

  it("leaves lessons saved before it unmarked", () => {
    const ws = { ...lesson(), steps: { ...lesson().steps, s1: { ...lesson().steps.s1!, revision: 2 } } };
    delete ws.viewed;
    expect(wasUpdated(ws, "s1")).toBe(false);
  });
});

describe("finished steps and chapters", () => {
  it("finishes a step with a task once it's done, and one without once seen or passed", () => {
    let ws = lesson();
    expect(isFinished(ws, "s1")).toBe(false);
    ws = markViewed(ws, "s1");
    expect(isFinished(ws, "s1")).toBe(true);
    expect(isFinished(ws, "s2")).toBe(false);
    ws = answer(ws, "s2", 1);
    expect(isFinished(ws, "s2")).toBe(false);
    ws = answer(ws, "s2", 0);
    expect(isFinished(ws, "s2")).toBe(true);
    expect(chapterFinished(ws, "c1")).toBe(true);
    expect(chapterFinished(ws, "c2")).toBe(false);
    expect(isFinished({ ...lesson(), at: "s3" }, "s1")).toBe(true);
  });

  it("doesn't count a step seen before it was rewritten", () => {
    const ws = writeStep(markViewed(lesson(), "s1"), "s1", plain("Look again."), registry).workspace;
    expect(isFinished(ws, "s1")).toBe(false);
    expect(isFinished(markViewed(ws, "s1"), "s1")).toBe(true);
  });
});

describe("starting over", () => {
  it("clears every answer and goes back to the first step, keeping the steps", () => {
    let ws = answer(markViewed({ ...lesson(), at: "s3" }, "s1"), "s2", 0);
    expect(hasProgress(ws)).toBe(true);
    ws = startOver(ws);
    expect(ws.at).toBe("s1");
    expect(ws.tasks).toEqual({});
    expect(Object.keys(ws.steps)).toEqual(["s1", "s2", "s3"]);
    expect(isFinished(ws, "s1")).toBe(false);
    expect(isDone(ws, "s2")).toBe(false);
    expect(hasProgress(ws)).toBe(false);
    expect(ws.activity.at(-1)).toMatchObject({ kind: "reset", summary: expect.stringContaining("Started the lesson over") });
  });
});

describe("retrying a step", () => {
  it("clears that step's answer only, and tells the AI", () => {
    let ws = answer(answer(lesson(), "s2", 1), "s2", 0);
    expect(isDone(ws, "s2")).toBe(true);
    ws = retryStep({ ...ws, at: "s2" }, "s2");
    expect(isDone(ws, "s2")).toBe(false);
    expect(ws.tasks.s2).toBeUndefined();
    expect(ws.activity.at(-1)).toMatchObject({ kind: "reset", target: "s2", summary: expect.stringContaining("try it again") });
    // Answering again counts from the start.
    expect(answer(ws, "s2", 0).tasks.s2).toMatchObject({ done: true, attempts: 1 });
  });

  it("does nothing on a step without a task", () => {
    const ws = lesson();
    expect(retryStep(ws, "s1")).toBe(ws);
  });
});
