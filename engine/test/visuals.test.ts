import type { GoalTask, LessonStep, Stage } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { checkStep } from "../src/quality.ts";
import { modelOf } from "../src/stage.ts";
import { givenTarget } from "../src/targets.ts";
import { drawingProblems } from "../src/visuals.ts";
import { registry } from "./fixture.ts";

const goal = (prompt: string, task: Partial<GoalTask>): GoalTask => ({ type: "goal", prompt, ...task }) as GoalTask;
const step = (controls: string[], task?: GoalTask): LessonStep =>
  ({ id: "s1", title: "T", text: "Price and demand.", notes: [], controls, readouts: [], changes: [], revision: 0, task }) as unknown as LessonStep;

describe("a goal that only sets a control to a number the prompt gives", () => {
  const reach = (to: number, of = "p") => ({ reach: { of, to, within: 0.1 } });

  it("flags a reach on the step's own control when the prompt says the number", () => {
    const [w] = givenTarget(goal("Set price to $3.", reach(3)), step(["p"]));
    expect(w).toMatch(/^task: "Set price to \$3\." gives the number to set p to \(3\)/);
    expect(w).toMatch(/find the price where nobody is left waiting/);
    expect(givenTarget(goal("Raise price to $7.00.", reach(7)), step(["p"]))).toHaveLength(1);
    expect(givenTarget(goal("Raise the price to 5.5 dollars.", reach(5.5)), step(["p"]))).toHaveLength(1);
  });

  it("flags a when that compares the bare control with the prompt's number", () => {
    expect(givenTarget(goal("Raise price to $7.", { when: "p >= 7" }), step(["p"]))).toHaveLength(1);
    expect(givenTarget(goal("Set it to 3.", { when: "abs(p - 3) < 0.1" }), step(["p"]))).toHaveLength(1);
  });

  it("leaves real goals alone", () => {
    // What's reached isn't a control: the learner has to find where it happens.
    expect(givenTarget(goal("Find the price where quantities match.", reach(0, "qs - qd")), step(["p"]))).toEqual([]);
    // A control, but the prompt doesn't give the number.
    expect(givenTarget(goal("Find the price where nobody is left waiting.", reach(3)), step(["p"]))).toEqual([]);
    // A number in the prompt that isn't the control's target (it's a temperature the control makes).
    expect(givenTarget(goal("Squeeze the gas until it's at least 35°C.", { when: "-33 + 8*s >= 35" }), step(["s"]))).toEqual([]);
    // A value the step doesn't hand the learner.
    expect(givenTarget(goal("Set price to $3.", reach(3)), step(["q"]))).toEqual([]);
    // A live quote isn't a number written in.
    expect(givenTarget(goal("Get the price to {target}.", reach(3)), step(["p"]))).toEqual([]);
  });

  it("reaches the agent through checkStep", () => {
    const stage = { items: [], bindings: [], values: { p: { value: 1, min: 0, max: 10 } }, formulas: {} } as unknown as Stage;
    const { warnings } = checkStep(step(["p"], goal("Set price to $3.", reach(3))), stage, stage, registry);
    expect(warnings.some((w) => w.includes("gives the number to set p to (3)"))).toBe(true);
  });
});

const plot = (functions: unknown[], d: number, values: Stage["values"] = {}): Stage =>
  ({
    items: [{ id: "graph", kind: "math.plot", state: { functions, params: { d: { value: d, min: 0, max: 4 } }, xRange: [0, 10], yRange: [0, 14] }, display: {}, live: { "params.d.value": "d" } }],
    bindings: [],
    values,
    formulas: {},
  }) as unknown as Stage;
const empty = { items: [], bindings: [], values: {}, formulas: {} } as unknown as Stage;
const problems = (stage: Stage, before = empty) => drawingProblems(stage, before, modelOf(stage));

describe("two visible curves that coincide", () => {
  const demand = { expr: "10+d-x", label: "Demand" };
  const old = { expr: "10-x", label: "Old demand", dashed: true };

  it("flags a stale curve drawn exactly under the live one, naming both", () => {
    const [w] = problems(plot([demand, old], 0));
    expect(w).toMatch(/^graph: functions\[0\] "Demand" \(10\+d-x\) and functions\[1\] "Old demand" \(10-x\) draw on top of each other at the step's values \(d = 0\)/);
    expect(w).toMatch(/Remove the stale one, or hold it back/);
  });

  it("leaves curves that differ, cross, or coincide only off screen", () => {
    expect(problems(plot([demand, old], 2))).toEqual([]);
    expect(problems(plot([demand, { expr: "x", label: "Supply" }], 0))).toEqual([]);
    expect(problems(plot([{ expr: "100+x", label: "a" }, { expr: "100+x+d", label: "b" }], 0))).toEqual([]);
    expect(problems(plot([{ expr: "10-x", label: "a", domain: [0, 4] }, { expr: "10-x", label: "b", domain: [6, 10] }], 0))).toEqual([]);
  });

  it("leaves an unlabelled ghost marking where the live curve started", () => {
    expect(problems(plot([demand, { expr: "10-x", dashed: true }], 0))).toEqual([]);
  });

  it("warns on the step that makes it, not on every step after", () => {
    const stage = plot([demand, old], 0);
    expect(problems(stage, stage)).toEqual([]);
    expect(problems(stage, plot([demand, old], 2))).toHaveLength(1);
  });
});

const chart = (token: Record<string, unknown>, at: string, values: Stage["values"], formulas: Stage["formulas"] = {}): Stage =>
  ({
    items: [{ id: "flow", kind: "flow.chart", state: { nodes: [], edges: [], tokens: [{ count: 1, repeat: false, ...token }] }, display: {}, live: { [`tokens.${token.id}.at`]: at } }],
    bindings: [],
    values,
    formulas,
  }) as unknown as Stage;
const route = ["tap", "torque", "launch", "go"];
const t01 = { t: { value: 0, min: 0, max: 1, play: { loop: false } } };

describe("a flow token whose value can't reach the end of its route", () => {
  it("flags a 0–1 played value across a four-node route, saying where it stops and what max to give", () => {
    const [w] = problems(chart({ id: "car", route }, "t", t01));
    expect(w).toMatch(/^flow: token "car" moves by at = t, which reaches 1 at most, so it stops at torque and never reaches go/);
    expect(w).toMatch(/from 0 at the first node to 3 at the last of the route's 4 nodes; make t's max 3/);
  });

  it("follows a formula of one value, and a value held back by a switch", () => {
    expect(problems(chart({ id: "car", route }, "2*t", t01))).toHaveLength(1);
    expect(problems(chart({ id: "car", route }, "k", t01, { k: "t + 1" }))).toHaveLength(1);
    expect(problems(chart({ id: "car", route }, "on ? t : -1", { ...t01, on: { value: 0, min: 0, max: 1 } }))).toHaveLength(1);
  });

  it("lets a value that reaches the end, or a fixed at, be", () => {
    expect(problems(chart({ id: "car", route }, "t", { t: { value: 0, min: 0, max: 3, play: { loop: false } } }))).toEqual([]);
    expect(problems(chart({ id: "car", route }, "3*t", t01))).toEqual([]);
    expect(problems(chart({ id: "car", route }, "t - 1", { t: { value: 0, min: 0, max: 4, play: { loop: false } } }))).toEqual([]);
  });

  it("lets a looping stream run past the end, but not loop short of one gap", () => {
    const lap = ["a", "b", "c", "d", "a"];
    expect(problems(chart({ id: "fluid", route: lap, repeat: true, count: 6 }, "t", { t: { value: 0, min: 0, max: 40, play: { loop: false } } }))).toEqual([]);
    expect(problems(chart({ id: "fluid", route: lap, repeat: true, count: 4 }, "t", t01))).toEqual([]);
    expect(problems(chart({ id: "heat", route: ["a", "b"], repeat: true, gap: 0.34 }, "t", t01))).toEqual([]);
    const [w] = problems(chart({ id: "fluid", route: lap, repeat: true, count: 1 }, "t", t01));
    expect(w).toMatch(/^flow: token "fluid" repeats, but at = t only runs 1 hop, less than the 4 between its tokens/);
  });
});
