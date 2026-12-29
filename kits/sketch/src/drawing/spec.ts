import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { drawingBeats } from "./beats.ts";
import { checkDrawing } from "./checks.ts";
import { arrowKind, circle, grid, group, handle, icon, line, path, rect, section, Shape, text } from "./kinds.ts";

const State = z
  .object({
    frame: z
      .tuple([z.number().positive(), z.number().positive()])
      .default([100, 75])
      .describe("Width and height of your drawing, in your own units: [100, 75] means x runs 0–100 and y 0–75. It sets the shape of the picture and is fitted to the panel at one scale, so circles stay round"),
    yUp: z
      .boolean()
      .default(false)
      .describe("false: origin at the top left, y grows downward (like a screen or a page). true: origin at the bottom left, y grows upward (like a graph). Angles turn clockwise with y down, anticlockwise with yUp"),
    shapes: z
      .array(Shape)
      .min(1)
      .max(80)
      .describe(
        "The drawing, in order: later shapes are drawn on top. Kinds: rect, circle (also ellipse, wedge, arc, ring), line, arrow, path (outlines, polygons, smooth curves), text, icon (a real thing by name: a flame, pump, valve, truck), group (parts that move together), handle (what the learner drags), grid (charts, boards, pixels), section (a side-on cut through ground and water: canals, a lock, a dam; the kit draws every join). Any number can be live, e.g. x: {\"=\": \"t * 10\"}. Give an id to anything a later step changes",
      ),
    focus: z
      .array(z.string())
      .default([])
      .describe("Ids of the shapes this step is about: they glow softly in accent and their labels turn accent. Change it step by step to walk through the parts"),
    details: z
      .array(
        z.strictObject({
          title: z.string().min(1).max(24).describe("The part's name, shown on its button, e.g. 'Setup' or 'The valve'"),
          text: z.string().min(1).max(220).describe("Two short sentences, at most 220 characters (it floats over the drawing on a phone), on what this part is and why it matters, in plain words. It stays true whatever the values are, so name rules, not this moment's numbers"),
          parts: z.array(z.string()).min(1).max(16).describe("Ids of the shapes this is about; tapping any of them opens it, and they glow while it's open. A group's id covers its parts"),
        }),
      )
      .max(8)
      .default([])
      .describe(
        "Parts the learner can tap for more, at their own pace: each makes its shapes a tap target and adds a named button under the drawing; the words show under it. For an explainer with depth on demand (what each part is, why it matters) instead of packing it into the step text. Optional reading, never a task: the step still teaches without it",
      ),
    note: z.string().max(80).optional().describe("One short honesty line under the drawing when it simplifies something real, e.g. 'Simplified: real chambers aren't this shape'"),
  })
  .superRefine(checkDrawing);

const Display = z.object({
  labels: z.boolean().default(true).describe("Shapes' labels. Turn off for a quiz where the learner names the parts"),
});

export type DrawingState = z.output<typeof State>;
export type DrawingDisplay = z.output<typeof Display>;

export const drawing = defineComponent({
  type: "drawing",
  title: "Sketch drawing",
  goodFor: [
    "a picture no other component draws: an organ, a machine part, a photo's composition, a page layout",
    "a schematic that moves with a lesson value: a heart beating, a pin lifting, a moon's lit part sweeping",
    "boards, charts and pixel grids: knitting charts, chess boards, seating plans, database tables",
    "something the learner drags into place: a subject in a photo, a piece on a board, a dial",
  ],
  state: State,
  authoring: { rect, circle, line, arrow: arrowKind, path, text, icon, group, handle, grid, section },
  display: Display,
  size: { cols: 4, rows: 3 },
  minWidth: 240,
  beats: drawingBeats,
  properties: {
    "shapes.*.x": { type: "number", description: "Where a handle is in x, in the drawing's units" },
    "shapes.*.y": { type: "number", description: "Where a handle is in y" },
    "shapes.*.angle": { type: "number", description: "A handle on a circle (around): its angle in degrees" },
    "shapes.*.row": { type: "number", description: "A handle snapped to a grid: the row it's on, counted from the grid's `from` corner" },
    "shapes.*.col": { type: "number", description: "A handle snapped to a grid: the column it's on" },
    "shapes.*.shown": { type: "number", description: "A grid with shown: how many cells are done (whole)" },
  },
  inputs: {
    "shapes.*.x": { type: "number", description: "A handle's x" },
    "shapes.*.y": { type: "number", description: "A handle's y" },
    "shapes.*.angle": { type: "number", description: "A handle's angle (with around)" },
    "shapes.*.shown": { type: "number", description: "A grid's done-cell count" },
  },
  model: {
    models: "A schematic drawn for this lesson: shapes, sizes and motion are what the lesson set, not measured or simulated.",
    assumes: ["Proportions and positions are the lesson author's sketch of the idea."],
    cannotShow: ["Anything physical the lesson didn't write in: no forces, flow or timing are worked out."],
  },
  example: {
    frame: [160, 90],
    shapes: [
      { kind: "circle", id: "sun", x: 14, y: 45, r: 9, label: "Sun" },
      { kind: "arrow", id: "ray1", from: [30, 33], to: [62, 33], tone: "muted", line: "dashed", weight: "fine" },
      { kind: "arrow", id: "ray2", from: [30, 57], to: [62, 57], tone: "muted", line: "dashed", weight: "fine" },
      { kind: "circle", id: "orbit", x: 100, y: 45, r: 34, fill: "none", tone: "muted", line: "dashed", weight: "fine" },
      { kind: "circle", id: "earth", x: 100, y: 45, r: 8, label: "Earth" },
      { kind: "circle", id: "moon", x: 134, y: 45, r: 6, tone: "muted", fill: "solid", line: "none", label: "Moon" },
      { kind: "circle", id: "lit", x: 134, y: 45, r: 6, sweep: [90, 270], fill: "solid", line: "none", tone: "accent" },
    ],
    focus: ["lit"],
    note: "Not to scale: the Moon is about 30 Earths away",
  },
});
