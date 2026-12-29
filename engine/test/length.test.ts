import type { StepDraft as StepInput } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { createWorkspace, writeStep } from "../src/index.ts";
import { linesOver } from "../src/length.ts";
import { registry } from "./fixture.ts";

const setup: StepInput = {
  text: "Turn the dial.",
  controls: ["p"],
  changes: [
    { do: "define", values: { p: { value: 2, min: 0, max: 10, format: "0.0" } }, formulas: { double: "2*p" } },
    { do: "add", items: [{ id: "a", kind: "test.dial", state: { value: { "=": "p" } }, display: {} }] },
  ],
};
const ws = () => writeStep(createWorkspace("Doubling", ["Meet p", "Predict"]), "s1", setup, registry).workspace;
const step = (text: string, feedback: string, wrongFeedback = "No: it doubles."): StepInput => ({
  text,
  changes: [{ do: "set", values: { p: 3 } }],
  task: {
    type: "predict",
    prompt: "What happens to double when p goes up by one?",
    options: [
      { label: "It goes up by two", correct: true, feedback },
      { label: "It goes up by one", feedback: wrongFeedback, shows: [{ do: "set", values: { p: 4 } }] },
      { label: "It stays the same", feedback: wrongFeedback, shows: [{ do: "set", values: { p: 3.5 } }] },
    ],
    reveal: [{ do: "set", values: { p: 4 } }],
  },
});
const draft = (s: StepInput) => ({ controls: [], readouts: [], notes: [], ...s }) as Parameters<typeof linesOver>[0];
const para = "This paragraph explains the same idea in other words so that it runs on a while. ".repeat(2).trim();
const long = "Right, and here is why, at some length, so that the feedback box takes up several lines of the panel under the options. ".repeat(2).slice(0, 215);

describe("a step's length once answered", () => {
  it("counts the pick, the right answer and the longest feedback, not every option", () => {
    // Opened, three short options fit; answered, two options shut and only the feedback grows.
    expect(linesOver(draft(step(para, "Yes.")))).toEqual({ opened: 0, answered: 0 });
    expect(linesOver(draft(step(para, long))).answered).toBeGreaterThan(0);
    // A wrong prediction keeps the right answer under it, and the box holds the longer feedback.
    expect(linesOver(draft(step(para, "Yes.", long))).answered).toBeGreaterThan(0);
  });

  it("warns, never refuses, when the answered step won't fit", () => {
    const result = writeStep(ws(), "s2", step(para, long), registry);
    expect(result.warnings.join("\n")).toMatch(/Once answered, this step runs about \d+ lines? past the window/);
    expect(writeStep(ws(), "s2", step(para, "Yes: two for each one."), registry).warnings.join("\n")).not.toMatch(/Once answered/);
  });
});
