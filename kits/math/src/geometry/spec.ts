import { defineComponent } from "@explore/protocol";
import { LINE, MARK } from "../shared/beats.ts";
import { z } from "zod";
import { duplicates, Id, Label, Range } from "../shared/zod.ts";

const GPoint = z.object({
  id: Id.describe("Names the point: segments, circles, polygons and angles refer to it, and it's the default label, e.g. 'A'"),
  x: z.number().describe('Position across. May follow a lesson value live ({"=": "p"}); dragging the point then writes back to p'),
  y: z.number().describe("Position up; may be live, like x"),
  draggable: z.boolean().default(true).describe("Let the learner drag it, snapping to display.snap. Draggable points are accent, fixed ones ink"),
  label: Label.optional().describe("Shown beside the point instead of its id, e.g. 'A′'"),
});
const Segment = z.object({
  from: Id.describe("Id of the point it starts at"),
  to: Id.describe("Id of the point it ends at"),
  showLength: z.boolean().default(false).describe("Write its length beside it, live as the points move"),
});
const Circle = z
  .object({
    center: Id.describe("Id of the centre point"),
    through: Id.optional().describe("Id of a point on the circle; the radius follows it as it moves"),
    radius: z.number().positive().optional().describe("A set radius, instead of 'through'; may be live"),
  })
  .refine((c) => (c.through === undefined) !== (c.radius === undefined), "A circle needs either 'through' or 'radius'");
const Polygon = z.object({
  id: Id.describe("Names the polygon, for its area property (polygons.T.area), e.g. 'T'"),
  points: z.array(Id).min(3).describe("Ids of its corners in order round the shape, e.g. ['A', 'B', 'C']"),
  shade: z.boolean().default(true).describe("Fill it with a faint accent tint; false leaves just the outline"),
  showArea: z.boolean().default(false).describe("Write its area inside, live as the corners move"),
});
const Angle = z.object({
  id: Id.optional().describe("Names the angle for its properties; defaults to from + at + to, e.g. 'ABC'"),
  at: Id.describe("Id of the corner point (the vertex)"),
  from: Id.describe("Id of a point on one arm"),
  to: Id.describe("Id of a point on the other arm"),
  showValue: z.boolean().default(true).describe("Write the angle in degrees beside its mark, live as the points move"),
});

const State = z
  .object({
    points: z.array(GPoint).max(12).default([]).describe("Named points; everything else is built on them and follows when they move"),
    segments: z.array(Segment).max(16).default([]).describe("Straight lines between two points"),
    circles: z.array(Circle).max(4).default([]).describe("Circles round a point: through another point, or with a set radius"),
    polygons: z.array(Polygon).max(4).default([]).describe("Closed shapes through points in order: triangles, quadrilaterals"),
    angles: z.array(Angle).max(6).default([]).describe("Angle marks at a corner, never over 180°; a right angle shows as a small square"),
    xRange: Range.default([-5, 5]).describe("The x values shown, [min, max]. One unit is the same length on both axes, so the view may show a little more to keep shapes true"),
    yRange: Range.default([-4, 4]).describe("The y values shown, [min, max]; see xRange"),
  })
  .superRefine((s, ctx) => {
    const ids = new Set(s.points.map((p) => p.id));
    for (const d of duplicates(s.points.map((p) => p.id))) ctx.addIssue({ code: "custom", path: ["points"], message: `Duplicate point id "${d}"` });
    const need = (path: (string | number)[], id: string | undefined) => {
      if (id !== undefined && !ids.has(id)) ctx.addIssue({ code: "custom", path, message: `No point "${id}"` });
    };
    s.segments.forEach((g, i) => (need(["segments", i, "from"], g.from), need(["segments", i, "to"], g.to)));
    s.circles.forEach((c, i) => (need(["circles", i, "center"], c.center), need(["circles", i, "through"], c.through)));
    s.polygons.forEach((p, i) => p.points.forEach((id, j) => need(["polygons", i, "points", j], id)));
    s.angles.forEach((a, i) => (need(["angles", i, "at"], a.at), need(["angles", i, "from"], a.from), need(["angles", i, "to"], a.to)));
  });

const Display = z.object({
  grid: z.boolean().default(true).describe("Light grid lines"),
  axes: z.boolean().default(false).describe("Draw the x and y axes, for coordinate geometry"),
  axisNumbers: z.boolean().default(false).describe("Numbers along the axes, for coordinate geometry"),
  labels: z.boolean().default(true).describe("Point names. Lengths, angles and areas show whenever they're asked for"),
  snap: z.number().min(0).default(0.1).describe("Dragged points snap to this step; 0 for none"),
});

export type GeometryState = z.output<typeof State>;
export type GeometryDisplay = z.output<typeof Display>;

export const angleId = (a: { id?: string | undefined; at: string; from: string; to: string }) => a.id ?? `${a.from}${a.at}${a.to}`;
export const segmentId = (s: { from: string; to: string }) => `${s.from}${s.to}`;

export const geometry = defineComponent({
  type: "geometry",
  title: "Geometry canvas",
  goodFor: ["angles, lengths and areas", "triangles and polygons", "circles", "constructions the learner can drag"],
  state: State,
  display: Display,
  size: { cols: 3, rows: 3 },
  minWidth: 280,
  beats: { describe: "Points by id: appear, highlight. Polygons by id: appear, draw, highlight", parts: (s) => { const st = s as { points?: { id: string }[]; polygons?: { id: string }[] }; return Object.fromEntries([...(st.points ?? []).map((p) => [p.id, MARK]), ...(st.polygons ?? []).map((g) => [g.id, LINE])]); } },
  properties: {
    "points.*.x": { type: "number", description: "Point x" },
    "points.*.y": { type: "number", description: "Point y" },
    "angles.*.degrees": { type: "number", description: "Angle in degrees (0–180). Id defaults to from+at+to, e.g. 'ABC'" },
    "angles.*.radians": { type: "number", description: "The same angle in radians (0–π)" },
    "segments.*.length": { type: "number", description: "Segment length. Id is from+to, e.g. 'AB'" },
    "polygons.*.area": { type: "number", description: "Polygon area" },
  },
  inputs: {
    "points.*.x": { type: "number", description: "Point x" },
    "points.*.y": { type: "number", description: "Point y" },
  },
  example: {
    points: [
      { id: "A", x: -3, y: -2 },
      { id: "B", x: 3, y: -2 },
      { id: "C", x: 0, y: 2.5 },
    ],
    polygons: [{ id: "T", points: ["A", "B", "C"] }],
    angles: [{ at: "C", from: "A", to: "B" }],
  },
});
