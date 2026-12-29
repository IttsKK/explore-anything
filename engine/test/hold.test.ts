import type { LessonStep, Task, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { countAttempt, isFinished, markMet, answerHeld, changeHeld, holdOf, valueHeld } from "../src/index.ts";

const step = (task: Task | undefined, extra: Partial<LessonStep> = {}): LessonStep => ({
  id: "s1", title: "One", text: "", notes: [], controls: ["p", "q"], readouts: [], changes: [], revision: 0, ...(task ? { task } : {}), ...extra,
});
const ws = (s: LessonStep, done: boolean): Workspace =>
  ({ steps: { s1: s }, tasks: done ? { s1: { done: true, attempts: 1, revision: 0 } } : {} }) as unknown as Workspace;

const goal: Task = { type: "goal", prompt: "Get p past 5", when: "p > 5" };
const estimate: Task = { type: "estimate", prompt: "Guess", guess: "g", answer: "3", within: 1 };
const choice: Task = { type: "choice", prompt: "Which?", options: [{ label: "A", correct: true }, { label: "B", correct: false }] };

describe("what a done task holds", () => {
  it("holds nothing but the step's own locks while a task is open", () => {
    const hold = holdOf(ws(step(goal, { locked: ["iso"] }), false), "s1");
    expect(hold).toEqual({ all: false, values: ["iso"] });
    expect(valueHeld(hold, "p")).toBe(false);
    expect(valueHeld(hold, "iso")).toBe(true);
    expect(answerHeld(ws(step(goal), false), "s1")).toBe(false);
  });

  it("keeps credit while allowing exploration and reset after a goal", () => {
    const completed = ws(step(goal, { locked: ["iso"] }), true);
    const hold = holdOf(completed, "s1");
    expect(hold.all).toBe(false);
    expect(valueHeld(hold, "p")).toBe(false);
    expect(changeHeld(hold, { p: 0 })).toBe(false);
    expect(changeHeld(hold, {})).toBe(false);
    expect(changeHeld(hold, { p: 0, iso: 2 })).toBe(true);
    expect(answerHeld(completed, "s1")).toBe(false);
    expect(countAttempt(completed, "s1")).toBe(completed);
    expect(markMet(completed, "s1")).toBe(completed);
    expect(isFinished(completed, "s1")).toBe(true);
  });

  it("holds an estimate's guess once checked, and frees the rest to explore", () => {
    const hold = holdOf(ws(step(estimate), true), "s1");
    expect(hold.all).toBe(false);
    expect(valueHeld(hold, "g")).toBe(true);
    expect(valueHeld(hold, "p")).toBe(false);
    expect(changeHeld(hold, { g: 2 })).toBe(true);
    expect(changeHeld(hold, { p: 2 })).toBe(false);
  });

  it("leaves a choice's controls free: its options are what's held", () => {
    const hold = holdOf(ws(step(choice), true), "s1");
    expect(hold).toEqual({ all: false, values: [] });
    expect(answerHeld(ws(step(choice), true), "s1")).toBe(false);
  });
});
