import { defineComponent } from "@explore/protocol";
import { MARK } from "../shared/beats.ts";
import { z } from "zod";
import { duplicates, Id, Label, Range } from "../shared/zod.ts";

const Marker = z.object({
  id: Id.describe("Names the marker, for its property and input (markers.m.value), e.g. 'm'"),
  value: z.number().describe('Where the marker sits. May follow a lesson value live ({"=": "p"}); dragging it then writes back to p'),
  label: Label.optional().describe("Shown above the marker, e.g. '¾'; no name when left out"),
  draggable: z.boolean().default(false).describe("Let the learner slide it along the line, snapping to display.snap. Draggable markers are accent, fixed ones ink"),
});
const Interval = z
  .object({
    from: z.number().describe("Left end of the shaded stretch"),
    to: z.number().describe("Right end of the shaded stretch"),
    includeFrom: z.boolean().default(true).describe("A filled dot at 'from' (included, as in ≥); false draws it hollow (excluded, as in >)"),
    includeTo: z.boolean().default(true).describe("A filled dot at 'to' (included, as in ≤); false draws it hollow (excluded, as in <)"),
  })
  .refine((i) => i.from <= i.to, "Interval needs from ≤ to");
const Jump = z.object({
  from: z.number().describe("Where the arc starts"),
  by: z.number().describe("How far it jumps: positive goes right, negative left, e.g. from 2 by 3 lands on 5"),
  label: Label.optional().describe("Written above the arc, e.g. '+3'"),
});

const State = z
  .object({
    range: Range.default([-5, 5]).describe("The stretch of numbers shown, [min, max]"),
    step: z.number().positive().default(1).describe("Distance between ticks"),
    markers: z.array(Marker).max(8).default([]).describe("Dots on the line at given values"),
    intervals: z.array(Interval).max(4).default([]).describe("Shaded stretches of the line, for inequalities and ranges, e.g. -1 < x ≤ 3"),
    jumps: z.array(Jump).max(6).default([]).describe("Arrowed arcs above the line, from a value by an amount: adding and subtracting as hops"),
    answer: z
      .object({
        value: z.number().describe("The number the learner predicts; drawn as an ok-toned dot once revealed"),
        label: Label.optional().describe("Shown above the answer once revealed; defaults to the number"),
      })
      .optional().describe("Hidden until the 'reveal' action"),
    revealed: z.boolean().default(false).describe("Shows the answer. Usually leave it false: the 'reveal' action sets it once the learner has predicted"),
  })
  .superRefine((s, ctx) => {
    for (const d of duplicates(s.markers.map((m) => m.id))) ctx.addIssue({ code: "custom", path: ["markers"], message: `Duplicate marker id "${d}"` });
    if ((s.range[1] - s.range[0]) / s.step > 60) ctx.addIssue({ code: "custom", path: ["step"], message: "Too many ticks; use a larger step" });
  });

const Display = z.object({
  numbers: z.boolean().default(true).describe("Numbers under the ticks; when they'd crowd, only every 2nd, 5th or 10th is written"),
  snap: z.number().min(0).default(0).describe("Dragged markers snap to this step; 0 means hundredths"),
});

export type NumberlineState = z.output<typeof State>;
export type NumberlineDisplay = z.output<typeof Display>;

export const numberline = defineComponent({
  type: "numberline",
  title: "Number line",
  goodFor: ["negative numbers", "fractions and decimals on a line", "inequalities and intervals", "addition as jumps", "estimating where a value lies"],
  state: State,
  display: Display,
  size: { cols: 4, rows: 1 },
  minWidth: 300,
  beats: { describe: "Markers by id: appear, highlight", parts: (s) => Object.fromEntries(((s as { markers?: { id: string }[] }).markers ?? []).map((m) => [m.id, MARK])) },
  properties: {
    "markers.*.value": { type: "number", description: "Marker position" },
    answer: { type: "number", description: "The hidden answer; learners can predict it", predictable: true },
  },
  inputs: { "markers.*.value": { type: "number", description: "Marker position" } },
  actions: { reveal: { description: "Draws the hidden answer in", reveals: true } },
  example: {
    range: [-2, 2],
    step: 0.5,
    markers: [{ id: "m", value: 0.75, label: "¾", draggable: true }],
  },
});
