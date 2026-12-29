import { defineComponent } from "@explore/protocol";
import { LINE } from "../shared/beats.ts";
import { z } from "zod";
import { duplicates, Id, Label, Range } from "../shared/zod.ts";

const Vec = z.object({
  id: Id.describe("Names the vector, for its properties (vectors.u.length) and its default label, e.g. 'u'"),
  x: z.number().describe('The x component: how far across the arrow goes. May follow a lesson value live ({"=": "p"}); dragging the tip then writes back to p'),
  y: z.number().describe("The y component: how far up the arrow goes; may be live, like x"),
  from: z.tuple([z.number(), z.number()]).optional().describe("Tail position; default the origin"),
  draggable: z.boolean().default(true).describe("Let the learner drag the tip, snapping to display.snap; the tail stays put"),
  label: Label.optional().describe("Written beside the arrow instead of its id, e.g. 'v₁'"),
  tone: z
    .enum(["ink", "accent", "accent-2", "muted"])
    .default("ink")
    .describe("'ink' for the main arrows, 'accent' for the one to watch, 'accent-2' for a second kind beside it (velocity against force), 'muted' for context or how it was"),
});

const Matrix = z.object({
  a: z.number().describe('Top left: the x of î, where (1, 0) lands. May be live ({"=": "p"})'),
  b: z.number().describe("Top right: the x of ĵ, where (0, 1) lands; may be live"),
  c: z.number().describe("Bottom left: the y of î; may be live"),
  d: z.number().describe("Bottom right: the y of ĵ; may be live"),
  draggable: z.boolean().default(false).describe("Let the learner drag the basis vectors î = (a, c) and ĵ = (b, d)"),
});

const State = z
  .object({
    vectors: z.array(Vec).max(6).default([]).describe("Arrows, from the origin unless 'from' says otherwise"),
    showSum: z.boolean().default(false).describe("With two or more vectors: lay them tip to tail (faint) and draw their sum from the origin in the ok tone, with its value"),
    matrix: Matrix.optional().describe("Draws the plane transformed by [[a, b], [c, d]]"),
    xRange: Range.default([-5, 5]).describe("The x values shown, [min, max]. One unit is the same length on both axes, so the view may show a little more to keep angles true"),
    yRange: Range.default([-4, 4]).describe("The y values shown, [min, max]; see xRange"),
  })
  .superRefine((s, ctx) => {
    for (const d of duplicates(s.vectors.map((v) => v.id))) ctx.addIssue({ code: "custom", path: ["vectors"], message: `Duplicate vector id "${d}"` });
  });

const Display = z.object({
  grid: z.boolean().default(true).describe("Light grid lines"),
  axes: z.boolean().default(true).describe("Draw the x and y axes"),
  axisNumbers: z.boolean().default(false).describe("Numbers along the axes"),
  labels: z.boolean().default(true).describe("Vector names and the sum's value. î and ĵ are always named"),
  components: z.boolean().default(false).describe("Show each vector's (x, y) next to it"),
  snap: z.number().min(0).default(0.5).describe("Dragged tips snap to this step; 0 rounds to hundredths"),
});

export type VectorsState = z.output<typeof State>;
export type VectorsDisplay = z.output<typeof Display>;

export const vectors = defineComponent({
  type: "vectors",
  title: "Vectors and transforms",
  goodFor: ["vectors and their components", "adding vectors tip to tail", "length and direction", "2×2 matrices as transformations", "determinant as area scaling"],
  state: State,
  display: Display,
  size: { cols: 3, rows: 3 },
  minWidth: 280,
  beats: { describe: "Vectors by id (with their names): appear, draw, highlight", parts: (s) => Object.fromEntries(((s as { vectors?: { id: string }[] }).vectors ?? []).map((v) => [v.id, LINE])) },
  properties: {
    "vectors.*.x": { type: "number", description: "x component" },
    "vectors.*.y": { type: "number", description: "y component" },
    "vectors.*.length": { type: "number", description: "Length" },
    "vectors.*.angle": { type: "number", description: "Direction in degrees, 0–360 counterclockwise from +x" },
    "sum.x": { type: "number", description: "x of the sum of all vectors" },
    "sum.y": { type: "number", description: "y of the sum of all vectors" },
    "matrix.a": { type: "number", description: "Matrix entry a" },
    "matrix.b": { type: "number", description: "Matrix entry b" },
    "matrix.c": { type: "number", description: "Matrix entry c" },
    "matrix.d": { type: "number", description: "Matrix entry d" },
    "matrix.det": { type: "number", description: "Determinant ad − bc" },
  },
  inputs: {
    "vectors.*.x": { type: "number", description: "x component" },
    "vectors.*.y": { type: "number", description: "y component" },
    "matrix.a": { type: "number", description: "Matrix entry a" },
    "matrix.b": { type: "number", description: "Matrix entry b" },
    "matrix.c": { type: "number", description: "Matrix entry c" },
    "matrix.d": { type: "number", description: "Matrix entry d" },
  },
  example: {
    vectors: [
      { id: "u", x: 3, y: 1, label: "u" },
      { id: "v", x: 1, y: 2, label: "v", tone: "accent" },
    ],
    showSum: true,
  },
});
