import { z } from "zod";

/**
 * The parts of a physics world, as the AI writes them. Lengths are metres,
 * masses kilograms, times seconds, angles degrees. Any number may be live.
 */

export const TONES = ["ink", "accent", "accent-2", "muted", "ok", "warn"] as const;
export const SHAPES = ["ball", "block", "sheet"] as const;
export const ARROWS = ["velocity", "weight", "normal", "friction", "drag", "net"] as const;
/** What a graph can plot per body, and for the whole world. */
export const BODY_MEASURES = ["x", "y", "vx", "vy", "speed", "ke", "height"] as const;
export const WORLD_MEASURES = ["energy.kinetic", "energy.stored", "energy.lost", "energy.total", "momentum.x", "momentum.y"] as const;

export const Id = z.string().regex(/^[A-Za-z]\w*$/, "Use a short name like ball, ramp or earth").max(24);
const Label = z.string().max(24);
export const Tone = z
  .enum(TONES)
  .describe("Colour by meaning: 'ink' the main thing, 'accent' what's live or newest, 'accent-2' a second body beside it (the feather against the hammer), 'muted' context and old states, 'ok' right or reached, 'warn' wrong or a problem");
const XY = z.tuple([z.number(), z.number()]);
const Range = z.tuple([z.number(), z.number()]);

export const Body = z.object({
  id: Id.describe("Names the body for readouts, goals and the ghost: bodies.ball.lands, bodies.ball.speed"),
  shape: z
    .enum(SHAPES)
    .default("ball")
    .describe("'ball' rolls (a solid sphere); 'block' slides and can tip (a cube); 'sheet' is a thin flat plate that falls flat, catching the air (paper, a feather)"),
  mass: z.number().min(0.001).max(10000).default(1).describe("Kilograms, e.g. 0.005 for a feather, 1 for a hammer, 1000 for a car"),
  size: z.number().min(0.01).max(100).default(0.3).describe("Metres across: a ball's diameter, a block's side, a sheet's width. Sets how much air it catches"),
  x: z.number().default(0).describe("Start position across, metres. Ignored with 'on'"),
  y: z
    .number()
    .optional()
    .describe("Start height of its centre, metres. Leave it out to rest it on the ground. Ignored with 'on'"),
  on: Id.optional().describe("A surface id to start resting on, e.g. 'ramp': the body sits on top, turned to match, and tilts with it"),
  at: z.number().min(0).optional().describe("With 'on': metres along the surface from its 'from' end; defaults to the middle"),
  vx: z.number().default(0).describe("Start velocity across, m/s (positive is right). Set vx and vy to throw or launch it"),
  vy: z.number().default(0).describe("Start velocity up, m/s (positive is up)"),
  bounce: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe("How much speed a bounce keeps, 0 (thud) to 1 (bounces forever). Leave out for the shape's own: ball 0.6, block 0.1, sheet 0"),
  label: Label.optional().describe("A few words shown beside it, e.g. 'hammer'"),
  tone: Tone.optional().describe("Leave out: the first body is accent, the rest ink. 'muted' for a body that's only context"),
  arrows: z
    .array(z.enum(ARROWS))
    .max(6)
    .default([])
    .describe(
      "Arrows drawn on it as it moves: 'velocity' (accent), and the forces 'weight', 'normal' (the push of what it rests on), 'friction', 'drag' (air) and 'net' (their sum). Forces share one scale so lengths compare; e.g. ['weight', 'normal', 'friction'] on a ramp",
    ),
  trail: z
    .enum(["none", "line", "dots"])
    .default("none")
    .describe("'line' draws the path it took; 'dots' leaves a dot every 0.1 s, so the spacing shows its speed (strobe). Both rewind with time"),
  drag: z
    .enum(["none", "place", "launch"])
    .default("none")
    .describe(
      "What the learner can do to its start: 'place' drags where it starts (along its surface when 'on' one); 'launch' drags the tip of its start-velocity arrow like a slingshot, showing the dashed path it will take. Either sets time back to 0",
    ),
});

export const Surface = z.object({
  id: Id.describe("Names the surface, for bodies 'on' it and the ghost, e.g. 'ramp'"),
  from: XY.describe("One end, [x, y] in metres, e.g. [0, 0]. A ramp tilts about this end"),
  to: XY.optional().describe("The other end, [x, y]. Or give 'angle' and 'length' instead"),
  angle: z.number().min(-90).max(90).optional().describe("Degrees up from level, going right from 'from' (negative goes down). Use with 'length'; live to tilt it"),
  length: z.number().min(0.05).max(1000).optional().describe("Metres from 'from', with 'angle'"),
  friction: z.number().min(0).max(2).default(0.3).describe("How grippy it is to start sliding on (μ): 0 is ice, 0.3 wood, 0.8 rubber. A body at rest stays put while tanθ ≤ this"),
  sliding: z.number().min(0).max(2).optional().describe("μ once sliding, if lower than 'friction' (it usually is); defaults to the same"),
  label: Label.optional().describe("A few words by its middle, e.g. 'ramp'"),
  tone: Tone.optional().describe("Leave out for ink"),
  drag: z.enum(["none", "angle"]).default("none").describe("'angle' lets the learner tilt it by its high end, about 'from'. Give it as 'angle' and 'length' (a bare value writes back)"),
});

export const Attractor = z.object({
  id: Id.describe("Names it, e.g. 'planet'"),
  x: z.number().default(0).describe("Centre across, metres"),
  y: z.number().default(0).describe("Centre up, metres"),
  radius: z.number().min(0.1).max(1000).default(6).describe("Metres. Small and scaled: a 6 m planet with pull 9.8 needs about 7.7 m/s to orbit at its surface"),
  pull: z.number().min(0).max(100).default(9.8).describe("Gravity at its surface, m/s²; it weakens with distance squared. A body that hits the planet stays where it lands"),
  label: Label.optional().describe("A few words by it, e.g. 'planet'"),
});

const GhostBody = z.object({
  mass: z.number().min(0.001).max(10000).optional().describe("Mass in the ghost's run"),
  size: z.number().min(0.01).max(100).optional().describe("Size in the ghost's run"),
  x: z.number().optional().describe("Start x in the ghost's run"),
  y: z.number().optional().describe("Start y in the ghost's run"),
  vx: z.number().optional().describe("Start vx in the ghost's run"),
  vy: z.number().optional().describe("Start vy in the ghost's run"),
});
const GhostSurface = z.object({
  friction: z.number().min(0).max(2).optional().describe("μ in the ghost's run"),
  angle: z.number().min(-90).max(90).optional().describe("Angle in the ghost's run"),
  sliding: z.number().min(0).max(2).optional().describe("μ once sliding in the ghost's run, e.g. the 'friction' value to show a box that kept its grip"),
});

export const Ghost = z.object({
  label: Label.optional().describe("What's different, shown by the ghost, e.g. 'with air'"),
  gravity: z.number().min(0).max(100).optional().describe("Gravity in the ghost's run"),
  air: z.number().min(0).max(10).optional().describe("Air in the ghost's run, e.g. 1 to keep the 'with air' fall beside a vacuum one"),
  bodies: z.record(Id, GhostBody).optional().describe("Per body id, what's different: {feather: {mass: 1}}"),
  surfaces: z.record(Id, GhostSurface).optional().describe("Per surface id, what's different: {ramp: {friction: 0}}"),
  path: z
    .enum(["trail", "ahead"])
    .default("trail")
    .describe(
      "'trail' runs the ghost beside the real one, up to the moment shown. 'ahead' draws its whole path at once and the body where it ends: the picture of an answer before anything plays, e.g. a predict option's shows: {ghost: {label: 'lands closer', path: 'ahead', bodies: {ball: {vx: 2}}}}",
    ),
});

export const Series = z.object({
  of: z
    .string()
    .describe(
      "What to plot against time: '<body>.<measure>' with measure x, y, vx, vy, speed, ke (kinetic energy) or height (above the ground or its planet), e.g. 'ball.y'; or for the world 'energy.kinetic', 'energy.stored', 'energy.lost', 'energy.total', 'momentum.x', 'momentum.y'",
    ),
  label: Label.optional().describe("Shown by the line; defaults to the body's label and the measure, e.g. 'hammer height'"),
  tone: Tone.optional().describe("Leave out to match the body's tone"),
});

export const Mark = z
  .object({
    at: z.number().optional().describe('A moment: an upright line at this time, s; usually the learner\'s guess, live: {"=": "guess"}'),
    value: z
      .number()
      .optional()
      .describe("Or a level: a line across at this value on the vertical axis, e.g. a guessed speed in an estimate of bottomSpeed, live: {\"=\": \"guess\"}. The graph's range grows to show it"),
    label: Label.optional().describe("A few words by its top (a moment) or its right end (a level), e.g. 'your guess'"),
  })
  .refine((mk) => (mk.at === undefined) !== (mk.value === undefined), "A mark needs exactly one of 'at' (a moment) or 'value' (a level)");

export const Graph = z.object({
  plot: z.array(Series).min(1).max(3).describe("Up to three lines over time, drawn up to the current moment with a cursor, e.g. [{of: 'feather.y'}, {of: 'hammer.y'}]"),
  marks: z
    .array(Mark)
    .max(2)
    .default([])
    .describe(
      "Dashed lines on the graph, usually the learner's guess in an estimate, so their number moves something before they check: a moment, [{at: {\"=\": \"guess\"}, label: 'your guess'}] for when it lands, or a level, [{value: {\"=\": \"guess\"}, label: 'your guess'}] for a speed or height. When the run plays, its line meets the mark",
    ),
  unit: z.string().max(10).optional().describe("Unit for the vertical axis, e.g. 'm' or 'J'; worked out from the first series when left out"),
});

export const View = z.object({
  x: Range.describe("Metres across shown, [min, max]"),
  y: Range.describe("Metres up shown, [min, max]. The scale stays equal both ways, so the box grows to fit the panel"),
});

export const Ground = z.object({
  y: z.number().default(0).describe("Height of the ground, metres"),
  friction: z.number().min(0).max(2).default(0.3).describe("Its μ, as for a surface"),
});
