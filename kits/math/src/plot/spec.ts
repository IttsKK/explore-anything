import { exprIssue } from "@explore/kit-core";
import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { duplicates, Id, Label, Range, Tone } from "../shared/zod.ts";
import { plotBeats } from "./beats.ts";

const RESERVED = new Set(["x", "pi", "e", "tau"]);

export const Param = z
  .object({
    value: z.number().describe("The param's value now; its slider starts here"),
    min: z.number().describe("The smallest value the slider allows"),
    max: z.number().describe("The largest value the slider allows"),
    step: z.number().positive().default(0.01).describe("Slider step: the default 0.01 moves smoothly; 1 keeps it to whole numbers"),
    label: Label.optional().describe("The slider's name, e.g. 'slope'; defaults to the param's name"),
  })
  .refine((p) => p.min < p.max && p.value >= p.min && p.value <= p.max, "Param needs min < max and min ≤ value ≤ max");

const End = z.enum(["closed", "open", "none"]);

const Fn = z.object({
  expr: z.string().min(1).describe("In x and any params, e.g. 'a*sin(x)'"),
  label: Label.optional().describe("Shown at the end of the curve, e.g. 'y = x²'"),
  tone: Tone,
  dashed: z.boolean().default(false).describe("Faint and dashed, e.g. where a curve used to be"),
  domain: Range.optional().describe("Draw only for x in [min, max]: one piece of a piecewise function (give each piece its own entry)"),
  ends: z
    .tuple([End, End])
    .optional()
    .describe("Dots at the domain's two ends: 'closed' (included), 'open' (excluded) or 'none', e.g. ['closed', 'open']"),
});

const PlotPoint = z
  .object({
    id: Id.describe("Names the point, for tangents, properties like points.P.x and its default label, e.g. 'P'"),
    label: Label.optional().describe("Defaults to the id; \"\" for none"),
    tone: Tone.unwrap().default("accent").describe("Defaults to accent: the point is usually the live thing"),
    x: z.number().describe('Where the point is across. Make it live ({"=": "t"}) to move it with a lesson value, e.g. sliding along its curve as t plays'),
    y: z.number().optional().describe("Omit when 'on' is set; the curve decides"),
    on: z.number().int().min(0).optional().describe("Index of the function the point rides on"),
    draggable: z.boolean().default(false).describe("Let the learner drag it: along its curve when it has 'on', anywhere in the view otherwise"),
    trace: z.boolean().default(false).describe("Leave a faint trail where the point has been as live values move it, e.g. a point at (t, sin(t)) drawing a wave as t plays"),
  })
  .refine((p) => p.on !== undefined || p.y !== undefined, "A point needs 'y' or 'on'");

const XY = z.object({
  x: z.number().describe('x of this end; may follow a lesson value live ({"=": "p"})'),
  y: z.number().describe('y of this end; may follow a lesson value live ({"=": "q"})'),
});

const Segment = z.object({
  from: XY.describe("Where the segment starts"),
  to: XY.describe("Where the segment ends"),
  tone: Tone,
  style: z.enum(["line", "dashed", "band"]).default("line").describe("'band' is a wide, soft stroke that marks a gap or a span"),
});

const Guide = z
  .object({
    x: z.number().optional().describe('A vertical line at this x; may be live ({"=": "p"})'),
    y: z.number().optional().describe('A horizontal line at this y; may be live ({"=": "p"})'),
    label: Label.optional().describe("A few words beside the line, e.g. 'x = 2' or 'equilibrium'"),
  })
  .refine((g) => (g.x === undefined) !== (g.y === undefined), "A guide is either vertical (x) or horizontal (y)");

const FnIndex = z.number().int().min(0);

const Area = z
  .object({
    fn: FnIndex.optional().describe("Index of the function to shade from; with 'side'"),
    between: z.tuple([FnIndex, FnIndex]).optional().describe("Instead of fn: two function indexes, shading the gap between their curves"),
    side: z
      .enum(["axis", "above", "below"])
      .default("axis")
      .describe("With fn: 'axis' shades to the x axis (signed: parts below it too, e.g. an integral); 'above' or 'below' shades the whole view on that side of the curve (inequalities like y > x²)"),
    from: z.number().optional().describe("Left x; defaults to the left of the view (or the function's domain)"),
    to: z.number().optional().describe("Right x; defaults to the right of the view"),
    rects: z.number().min(1).max(100).optional().describe("Riemann rectangles instead of a smooth fill (fn with side 'axis'); rounded to a whole number"),
    rule: z.enum(["left", "right", "mid"]).default("left").describe("Where each rectangle's top meets the curve"),
    tone: Tone.unwrap().default("accent"),
    label: Label.optional().describe("Written inside the region, e.g. 'A' or 'y > x²'"),
    showValue: z.boolean().default(false).describe("Write the signed area inside the region (the rectangles' total when rects is set), live"),
  })
  .refine((a) => (a.fn === undefined) !== (a.between === undefined), "An area needs either 'fn' or 'between'");

const Curve = z
  .object({
    x: z.string().min(1).optional().describe("x in t and any params, e.g. '3*cos(t)'"),
    y: z.string().min(1).optional().describe("y in t and any params, e.g. '2*sin(t)'"),
    r: z.string().min(1).optional().describe("Polar instead of x and y: the radius at angle t, e.g. '2*sin(3*t)'"),
    t: z.tuple([z.number(), z.number()]).default([0, 2 * Math.PI]).describe("t runs from the first to the second; make the second live to draw the curve out as it grows"),
    tone: Tone,
    dashed: z.boolean().default(false).describe("Faint and dashed: a reference path, or where a curve used to be. Solid means what it is"),
    label: Label.optional().describe("Shown beside the curve, towards the end of its t range, e.g. 'r = 2'"),
  })
  .refine((c) => (c.r !== undefined) !== (c.x !== undefined && c.y !== undefined) && (c.x === undefined) === (c.y === undefined), "A curve needs 'x' and 'y' (in t), or 'r' (polar)");

const DataSet = z.object({
  points: z.array(z.tuple([z.number(), z.number()])).min(1).max(200).describe("[x, y] pairs, e.g. [[1, 2.1], [2, 3.9], [3, 6.2]]"),
  tone: Tone.unwrap().default("accent"),
  label: Label.optional().describe("Names the set, beside its points"),
});

const Categories = z.array(z.string().min(1).max(16)).min(2).max(4);

const Note = z.object({
  x: z.number().describe("x of the spot the note is pinned to; may be live, so the note moves with a value"),
  y: z.number().describe("y of the spot the note is pinned to; may be live"),
  text: z.string().min(1).max(32).describe("A few words, set just beside (x, y), e.g. 'local max' or 'v = 0'"),
  tone: Tone.unwrap().default("muted"),
});

const State = z
  .object({
    functions: z.array(Fn).max(4).default([]).describe("Curves y = f(x). Points, tangents and areas refer to them by index: 0 is the first"),
    params: z
      .record(z.string(), Param)
      .default({})
      .describe('Named numbers the expressions use, each with its own slider, e.g. {"a": {"value": 1, "min": -3, "max": 3}}. Not x, pi, e or tau. For a value the lesson moves, use a lesson value ({"=": "a"}) instead'),
    points: z.array(PlotPoint).max(6).default([]).describe("Dots on the graph: free at (x, y), or riding a function with 'on'"),
    tangents: z
      .array(z.object({ at: Id.describe("Id of a point that rides a function ('on'); the tangent follows it") }))
      .max(4)
      .default([])
      .describe('Tangent lines at points on a curve, with the slope written beside, e.g. [{"at": "P"}]'),
    guides: z.array(Guide).max(4).default([]).describe('Dashed lines across the whole view, vertical (x) or horizontal (y), to mark a value, e.g. {"y": 4, "label": "price"}'),
    segments: z.array(Segment).max(6).default([]).describe("Straight lines between two spots, e.g. a drop from a point to the axis, or a gap marked with 'band'"),
    areas: z.array(Area).max(4).default([]).describe("Shaded regions: under a curve, between two curves, or one side of a curve; optionally as Riemann rectangles"),
    curves: z.array(Curve).max(3).default([]).describe("Parametric (x and y in t) or polar (r in t) curves, for what y = f(x) can't draw: circles, spirals, roses, paths"),
    data: z.array(DataSet).max(3).default([]).describe("Scatter data: small dots, e.g. measurements beside a line of best fit in functions"),
    notes: z.array(Note).max(4).default([]).describe("Short text pinned to a spot on the graph"),
    xRange: Range.default([-5, 5]).describe("The x values shown, [min, max]"),
    yRange: Range.default([-3, 5]).describe("The y values shown, [min, max]"),
    xLabel: Label.optional().describe("What the x axis measures, e.g. 'Apples'"),
    yLabel: Label.optional().describe("What the y axis measures, e.g. 'Price'"),
    xCategories: Categories.optional().describe(
      "Names instead of numbers on x, e.g. ['Public', 'Private']: equal bands, low end first, dividers between. With xRange [0, n], band i's centre is x = i + 0.5. With yCategories: a 2×2 grid",
    ),
    yCategories: Categories.optional().describe("As xCategories, up the y axis, bottom band first. Use yRange [0, n]"),
  })
  .superRefine((s, ctx) => {
    const names = Object.keys(s.params);
    for (const n of names) {
      if (!/^[a-zA-Z]\w*$/.test(n) || RESERVED.has(n)) ctx.addIssue({ code: "custom", path: ["params", n], message: `"${n}" can't be a param name` });
    }
    const fnCount = s.functions.length;
    s.functions.forEach((f, i) => {
      const issue = exprIssue(f.expr, ["x", ...names]);
      if (issue) ctx.addIssue({ code: "custom", path: ["functions", i, "expr"], message: issue });
      if (f.ends && !f.domain) ctx.addIssue({ code: "custom", path: ["functions", i, "ends"], message: "'ends' marks the ends of a 'domain'; give the function one" });
    });
    // In a curve, t is the curve's own parameter (a param named t is hidden there).
    const inT = ["t", ...names.filter((n) => n !== "t")];
    s.curves.forEach((c, i) => {
      for (const key of ["x", "y", "r"] as const) {
        const issue = c[key] !== undefined ? exprIssue(c[key], inT) : undefined;
        if (issue) ctx.addIssue({ code: "custom", path: ["curves", i, key], message: issue });
      }
    });
    s.areas.forEach((a, i) => {
      for (const [k, n] of [["fn", a.fn], ["between", a.between?.[0]], ["between", a.between?.[1]]] as const) {
        if (n !== undefined && n >= fnCount) ctx.addIssue({ code: "custom", path: ["areas", i, k], message: `No function at index ${n}` });
      }
      if (a.rects !== undefined && (a.fn === undefined || a.side !== "axis")) ctx.addIssue({ code: "custom", path: ["areas", i, "rects"], message: "Rectangles go under one function: use 'fn' with side 'axis'" });
      if (a.showValue && a.fn !== undefined && a.side !== "axis") ctx.addIssue({ code: "custom", path: ["areas", i, "showValue"], message: "A region above or below a curve has no finite area to show" });
      if (a.between && a.side !== "axis") ctx.addIssue({ code: "custom", path: ["areas", i, "side"], message: "'side' goes with 'fn'; 'between' shades the gap between two curves" });
    });
    s.points.forEach((p, i) => {
      if (p.on !== undefined && p.on >= s.functions.length) ctx.addIssue({ code: "custom", path: ["points", i, "on"], message: `No function at index ${p.on}` });
    });
    for (const d of duplicates(s.points.map((p) => p.id))) ctx.addIssue({ code: "custom", path: ["points"], message: `Duplicate point id "${d}"` });
    s.tangents.forEach((t, i) => {
      const p = s.points.find((q) => q.id === t.at);
      if (!p || p.on === undefined) ctx.addIssue({ code: "custom", path: ["tangents", i, "at"], message: `Tangents need a point on a curve; "${t.at}" isn't one` });
    });
  });

export const Display = z.object({
  grid: z.boolean().default(true).describe("Light grid lines, one at each axis number"),
  axes: z.boolean().default(true).describe("Draw the x and y axes; xLabel and yLabel show only with them"),
  axisNumbers: z.boolean().default(true).describe("Numbers along the axes"),
  labels: z.boolean().default(true).describe("Names of functions, curves and data sets, and areas' labels and values. Point names, guide labels and notes always show"),
  sliders: z.boolean().default(true).describe("Show sliders for params; a param driven by a lesson value ({\"=\": \"a\"} as its value) never gets one, since the lesson already controls it"),
  equalAxes: z.boolean().default(false).describe("One unit is the same length on both axes, so circles look round and angles true; the view grows to fit"),
});

export type PlotState = z.output<typeof State>;
export type PlotDisplay = z.output<typeof Display>;

export const plot = defineComponent({
  type: "plot",
  title: "Function plot",
  goodFor: [
    "graphs of functions",
    "slope and tangents",
    "how a parameter changes a curve",
    "intercepts, maxima, minima",
    "curves that shift (supply and demand, models)",
    "area under a curve, integrals and Riemann sums",
    "inequalities and regions between curves",
    "piecewise functions",
    "parametric and polar curves",
    "scatter data and lines of best fit",
    "2×2 grids and named categories on an axis",
    "motion traced over time",
  ],
  state: State,
  display: Display,
  size: { cols: 4, rows: 3 },
  minWidth: 320,
  beats: plotBeats,
  properties: {
    "params.*": { type: "number", description: "Current value of a param slider" },
    "points.*.x": { type: "number", description: "Point x" },
    "points.*.y": { type: "number", description: "Point y" },
    "points.*.slope": { type: "number", description: "Slope of the curve at a point that rides on a function" },
    "areas.*.value": { type: "number", description: "An area's signed size (the rectangles' total when it has rects), by index" },
  },
  inputs: {
    "params.*.value": { type: "number", description: "A param's value (kept within its min and max)" },
    "points.*.x": { type: "number", description: "Point x; points on a curve follow it" },
  },
  example: {
    functions: [{ expr: "x^2", label: "y = x²" }],
    points: [{ id: "P", x: 1.2, on: 0, draggable: true }],
    tangents: [{ at: "P" }],
    xRange: [-3, 3],
    yRange: [-1, 6],
  },
});
