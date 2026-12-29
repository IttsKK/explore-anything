import { defineComponent, type PropertySpec } from "@explore/protocol";
import { z } from "zod";
import { Attractor, Body, Ghost, Graph, Ground, Surface, View } from "./fields.ts";
import { MODEL } from "./model.ts";
import { worldBeats } from "./beats.ts";
import { validate } from "./validate.ts";

const State = z
  .object({
    time: z
      .number()
      .default(0)
      .describe('Seconds since the start; the world shows this moment of its run. Make it live with a played value, {"=": "t"}, with t from 0 to `until` and play: {}, so it runs in real seconds and scrubs back exactly'),
    until: z.number().min(1).max(60).default(10).describe("Seconds the run is worked out for, for its measurements (lands, period): past the slowest landing, or that body's lands is null. Match it to the time value's max"),
    gravity: z.number().min(0).max(100).optional().describe("Uniform gravity, m/s²: 9.8 on Earth, 1.6 on the Moon, 0 in deep space. Defaults to 9.8; leave out with attractors"),
    air: z
      .number()
      .min(0)
      .max(10)
      .default(0)
      .describe("Air density as a multiple of sea-level air: 0 is a vacuum, 1 is normal air. Live (or toggled 0/1) to compare falling with and without air"),
    ground: z
      .union([z.literal(false), Ground])
      .optional()
      .describe("A flat ground across the whole world. Defaults to one at y 0 with friction 0.3, or none when there are attractors; false for none"),
    view: View.nullable().optional().describe("What part of the world to show, in metres. Leave out (or null) to fit the setup and its whole run"),
    bodies: z.array(Body).min(1).max(8).describe("Things that move: balls, blocks and sheets. Listed first is the main one (accent)"),
    surfaces: z.array(Surface).max(6).default([]).describe("Straight fixed surfaces: ramps, walls, tables, a mountain's slopes"),
    attractors: z
      .array(Attractor)
      .max(2)
      .default([])
      .describe("Planets: solid circles that pull everything towards their centre, weaker with distance squared. Replace uniform gravity (orbits, Newton's cannonball)"),
    ghost: Ghost.nullable()
      .optional()
      .describe(
        "A second run of the same world with one or two things different, drawn as dashed outlines and paths: 'same, but…'. E.g. {air: 1, label: 'with air'} after the air is turned off. null takes it away",
      ),
    graph: Graph.nullable()
      .optional()
      .describe("A time graph under the scene, sharing its clock, e.g. {plot: [{of: 'ball.y'}]}. Its scale is fixed from the whole run, so lines never rescale as they draw. Hidden when the panel is short; null takes it away"),
  })
  .superRefine(validate);

const Display = z.object({
  labels: z.boolean().default(true).describe("Body, surface and planet labels"),
  clock: z.boolean().default(true).describe("The time in a corner, e.g. '0.64 s'"),
  scale: z.boolean().default(true).describe("A scale bar, e.g. '1 m'"),
  path: z
    .enum(["trail", "ahead"])
    .default("trail")
    .describe("'trail' shows only where bodies have been; 'ahead' also dashes where bodies with a trail will go. Keep 'trail' in predict steps so the answer isn't shown"),
  keep: z
    .number()
    .int()
    .min(0)
    .max(3)
    .default(0)
    .describe("Faint paths of the learner's last few launches or drags in this step (up to 3), each labelled with what was different, e.g. '6 m/s'. Use with drag: 'launch'"),
});

export type WorldState = z.output<typeof State>;
export type WorldDisplay = z.output<typeof Display>;
export type BodyState = WorldState["bodies"][number];
export type SurfaceState = WorldState["surfaces"][number];

/** What a body publishes at the current moment, and from its whole run. */
const NOW: Record<string, string> = {
  x: "Its position across now, m",
  y: "Its height now, m",
  vx: "Its velocity across now, m/s",
  vy: "Its velocity up now, m/s",
  speed: "Its speed now, m/s",
  ke: "Its kinetic energy now, J",
  height: "Its lowest point's height above the ground or its planet now, m",
};
const RUN: Record<string, [string, boolean?]> = {
  lands: ["When it first lands on the ground or a planet after being in the air, s; null if it doesn't (check 'landed')", true],
  landed: ["1 if it lands within the run, else 0"],
  landX: ["Where it lands, m across; null if it doesn't", true],
  landSpeed: ["Its speed just before landing, m/s; null if it doesn't"],
  peak: ["The highest its centre gets, m (above the surface, round a planet)", true],
  bottomSpeed: ["Its speed when it first reaches its lowest point, m/s (the bottom of a ramp)", true],
  stops: ["When it comes to rest after moving, s; null if it doesn't (check 'stopped')"],
  stopped: ["1 if it comes to rest after moving, else 0"],
  stopX: ["Where it comes to rest, m across; null if it doesn't"],
  moved: ["1 if it moves more than 1 cm during the run, else 0 (a block that slides)"],
  period: ["One full lap of its planet, or from its first bounce to its second, s; null if none", true],
  around: ["Degrees it gets round its planet before landing (or by the end); over 360 is a full orbit"],
  orbits: ["1 if it goes right round its planet without landing, else 0"],
  vxEnd: ["Its velocity across at the end of the run, m/s", true],
  vyEnd: ["Its velocity up at the end of the run, m/s"],
};

const properties: Record<string, PropertySpec> = {
  time: { type: "number", description: "The moment shown, s" },
  "energy.kinetic": { type: "number", description: "All bodies' kinetic energy now, J" },
  "energy.stored": { type: "number", description: "All bodies' stored (gravitational) energy now, J, from the ground or the planet's surface" },
  "energy.lost": { type: "number", description: "Energy lost to air, friction and bounces so far, J" },
  "energy.total": { type: "number", description: "Kinetic plus stored now, J" },
  "momentum.x": { type: "number", description: "All bodies' momentum across now, kg·m/s" },
  "momentum.y": { type: "number", description: "All bodies' momentum up now, kg·m/s" },
};
for (const [k, d] of Object.entries(NOW)) properties[`bodies.*.${k}`] = { type: "number", description: d };
for (const [k, [d, predictable]] of Object.entries(RUN)) {
  properties[`bodies.*.${k}`] = { type: "number", description: `From the whole run, known before it plays: ${d}`, ...(predictable ? { predictable } : {}) };
  properties[`ghost.bodies.*.${k}`] = { type: "number", description: `The ghost's run: ${d}` };
}

const num = (description: string) => ({ type: "number" as const, description });

export const world = defineComponent({
  type: "world",
  title: "Physics world",
  goodFor: [
    "falling, with and without air: does heavier fall faster, terminal velocity",
    "throws and launches, and where they land",
    "ramps and friction: when a box starts to slide",
    "orbits: why the Moon doesn't fall down (Newton's cannonball)",
    "energy and momentum over time, on a graph under the scene",
  ],
  state: State,
  display: Display,
  size: { cols: 4, rows: 4 },
  minWidth: 300,
  beats: worldBeats,
  properties,
  inputs: {
    time: num("The moment shown, s"),
    gravity: num("Uniform gravity, m/s²"),
    air: num("Air density, × sea level"),
    "bodies.*.mass": num("A body's mass, kg"),
    "bodies.*.size": num("A body's size, m"),
    "bodies.*.x": num("A body's start x, m"),
    "bodies.*.y": num("A body's start y, m"),
    "bodies.*.vx": num("A body's start velocity across, m/s"),
    "bodies.*.vy": num("A body's start velocity up, m/s"),
    "surfaces.*.angle": num("A surface's angle, degrees"),
    "surfaces.*.friction": num("A surface's μ"),
    "attractors.*.pull": num("A planet's surface gravity, m/s²"),
  },
  model: MODEL,
  example: {
    time: 0.55,
    until: 3,
    bodies: [
      { id: "ball", label: "ball", vx: 2.4, vy: 4.6, trail: "dots", arrows: ["velocity"] },
      { id: "box", shape: "block", size: 0.4, label: "box", on: "ramp", at: 1.4, arrows: ["weight", "normal", "friction"] },
    ],
    surfaces: [{ id: "ramp", from: [2.4, 0], angle: 20, length: 2, friction: 0.5, label: "ramp" }],
  },
});

/** The whole-run measures published per body, e.g. 'lands' as bodies.ball.lands. */
export const RUN_KEYS = Object.keys(RUN);
