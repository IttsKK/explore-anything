import type { Change, LessonStep, Stage } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { vagueReferences } from "../src/references.ts";
import { coarseAmounts } from "../src/sliders.ts";

const stage = (state: Record<string, unknown>, kind = "math.plot"): Stage => ({ items: [{ id: "g", kind, state, display: {} }], bindings: [], values: {}, formulas: {} }) as unknown as Stage;
const twoCurves = stage({ functions: [{ expr: "10-x", label: "Demand" }, { expr: "x", label: "Supply" }], points: [{ x: 1, y: 2 }] });
const oneCurve = stage({ functions: [{ expr: "10-x", label: "Demand" }] });
const step = (text: string, prompt?: string): LessonStep =>
  ({ id: "s1", title: "T", text, notes: [], controls: [], readouts: [], changes: [], revision: 0, ...(prompt ? { task: { type: "choice", prompt, options: [] } } : {}) }) as unknown as LessonStep;

describe("words that point at one of several things", () => {
  it("flags 'this curve' in a question when two curves are on screen, naming them", () => {
    const [w] = vagueReferences(step("Demand and supply.", "As price rises, what happens along this curve?"), twoCurves);
    expect(w).toMatch(/^task\.prompt: "this curve" points at one curve, but the visual shows 2 \("Demand", "Supply"\)/);
    expect(w).toMatch(/"the demand curve"/);
  });

  it("flags 'that line' in the text and 'the curve' in a question", () => {
    expect(vagueReferences(step("Watch that line move."), twoCurves)).toHaveLength(1);
    expect(vagueReferences(step("Go on.", "Which way does the curve shift?"), twoCurves)).toHaveLength(1);
  });

  it("lets it be when there's only one, or the words say which", () => {
    expect(vagueReferences(step("Read it.", "What happens along this curve?"), oneCurve)).toEqual([]);
    expect(vagueReferences(step("Read it.", "What happens along this demand curve?"), twoCurves)).toEqual([]);
    expect(vagueReferences(step("Read it.", "What happens along the curve labelled Demand?"), twoCurves)).toEqual([]);
    expect(vagueReferences(step("Read it.", "Where is the point where they cross?"), stage({ points: [{}, {}] }))).toEqual([]);
  });

  it("reads 'the' in the text as following on from what came before", () => {
    expect(vagueReferences(step("The curve slides right."), twoCurves)).toEqual([]);
  });

  it("lets a step point back at the one it just named or introduced", () => {
    expect(vagueReferences(step("The **demand** curve slopes down.", "What happens along this curve as price rises?"), twoCurves)).toEqual([]);
    expect(vagueReferences(step("Spin is drawn as an arrow: the faster, the longer.", "What makes this arrow grow?"), stage({ vectors: [{ label: "L" }, { label: "τ" }] }))).toEqual([]);
  });

  it("counts shapes by kind, and graphs by component", () => {
    const sketch = stage({ shapes: [{ kind: "arrow" }, { kind: "arrow" }, { kind: "rect" }] }, "sketch.drawing");
    expect(vagueReferences(step("Follow this arrow."), sketch)).toHaveLength(1);
    expect(vagueReferences(step("Read this graph."), twoCurves)).toEqual([]);
  });
});

describe("amounts given coarse steps", () => {
  const define = (values: Record<string, unknown>): Change[] => [{ do: "define", values } as Change];

  it("flags a price that jumps in whole dollars", () => {
    const [w] = coarseAmounts(define({ p: { value: 6, min: 1, max: 9, step: 1, label: "Price" } }));
    expect(w).toMatch(/^p \("Price"\) moves in steps of 1, so its slider jumps between 9 positions/);
  });

  it("knows an amount by its format too", () => {
    expect(coarseAmounts(define({ w: { value: 1, min: 0, max: 4, step: 0.5, format: "0.0 m/s" } }))).toHaveLength(1);
  });

  it("leaves counts, fine steps, played values and other controls alone", () => {
    expect(coarseAmounts(define({ n: { value: 3, min: 1, max: 8, step: 1, label: "People" } }))).toEqual([]);
    expect(coarseAmounts(define({ p: { value: 5, min: 1, max: 9, step: 0.1, label: "Price" } }))).toEqual([]);
    expect(coarseAmounts(define({ p: { value: 5, min: 1, max: 9, label: "Price" } }))).toEqual([]);
    expect(coarseAmounts(define({ t: { value: 0, min: 0, max: 6, step: 1, label: "Speed", play: {} } }))).toEqual([]);
    expect(coarseAmounts(define({ s: { value: 1, min: 0, max: 3, step: 1, label: "Speed", control: "stepper" } }))).toEqual([]);
  });
});
