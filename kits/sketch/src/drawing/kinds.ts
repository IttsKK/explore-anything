import { isIcon, unknownIcon } from "@explore/kit-core";
import { z } from "zod";
import { ARROWS, CORNERS, Heat, Hue, Rgb, kindField, MARKS, Num, shared, SIZES, Tone, unknownKey, unknownKind, XY } from "./fields.ts";

/** One schema per kind, strict, so a field sketch doesn't have gets a message instead of a silent drop. */
function kind<K extends string, S extends z.ZodRawShape>(name: K, what: string, fields: S) {
  const shape = { kind: kindField(name, what), ...fields };
  const names = Object.keys(shape).filter((k) => k !== "kind");
  return z.strictObject(shape, { error: (iss) => (iss.code === "unrecognized_keys" ? unknownKey(name, iss.keys, names) : undefined) });
}

const arrow = z.enum(ARROWS).describe("Arrowheads: 'end' at `to`, 'start' at `from`, 'both', or 'none'");
const bend = Num("Bows the line into a curve: 0 straight, 1 a strong bow to one side, −1 the same bow to the other side (flip the sign if it bows the wrong way). Use about 0.3 for a gentle curve").optional();

export const rect = kind("rect", "A rectangle: a frame, page, bar, layer or tank", {
  ...shared,
  x: Num("Left edge (with yUp, the side nearest the origin): it covers x to x + w"),
  y: Num("Top edge with y down, bottom edge with yUp: it covers y to y + h, so a live h grows a bar away from its base"),
  w: Num("Width in the drawing's units"),
  h: Num("Height in the drawing's units. Live to fill a tank or grow a bar"),
  corners: z.enum(["round", "square"]).optional().describe("'round' (a small screen-sized radius, unless you say otherwise) or 'square' for things that tile"),
});

export const circle = kind("circle", "A circle, ellipse, wedge, arc or ring", {
  ...shared,
  x: Num("Centre x"),
  y: Num("Centre y"),
  r: z.union([z.number(), XY]).describe("Radius, or [rx, ry] for an ellipse. 0 hides it"),
  sweep: z
    .tuple([z.number(), z.number()])
    .optional()
    .describe("Only part of it: [from, to] in degrees, 0 pointing right. [0, 90] is a quarter wedge; with fill 'none', an arc. Live 'to' sweeps a pie slice or a moon's lit part"),
  inner: Num("Inner radius, to make a ring (with sweep, a ring segment). Smaller than r").optional(),
});

export const line = kind("line", "A straight or bowed line: a rule, guide, valve flap or clock hand", {
  ...shared,
  from: XY.describe("Start point [x, y]"),
  to: XY.describe("End point [x, y]"),
  bend,
  arrow: arrow.optional(),
});

export const arrowKind = kind("arrow", "A line with an arrowhead at its end: flow, direction, a force drawn schematically", {
  ...shared,
  from: XY.describe("Tail [x, y]"),
  to: XY.describe("Tip [x, y]"),
  bend,
  arrow: arrow.optional().describe("Where the heads go; 'end' (at `to`) unless you say otherwise. 'both' for two-way"),
});

export const path = kind("path", "A shape through a list of points: an outline, organ, leaf, route or polygon", {
  ...shared,
  points: z.array(XY).min(2).max(64).describe("The points it passes through, in order, e.g. [[10, 40], [30, 10], [50, 40]]. Each number can be live, so an outline can squeeze or open"),
  closed: z.boolean().optional().describe("Joins the last point back to the first and fills it (a polygon, an organ). Open unless you say otherwise"),
  smooth: z.boolean().optional().describe("A smooth curve through the points instead of straight lines: for organic outlines like a leaf, heart or blob"),
  arrow: arrow.optional(),
});

export const text = kind("text", "Words placed exactly where you put them: a title, a caption, a live number", {
  ...shared,
  x: Num("Where the text sits (see align)"),
  y: Num("The text's vertical middle"),
  text: z.string().min(1).max(32).describe("A few words, at most 32 characters. {} is replaced by `value`, e.g. '{} beats a minute'"),
  value: Num("A number to write where {} is; make it live to show a lesson value on the drawing").optional(),
  digits: z.number().int().min(0).max(4).optional().describe("Decimal places for value: 0 unless you say otherwise"),
  size: z.enum(SIZES).optional().describe("'small' 12px for captions, 'normal' 13px, 'large' 16px bold for a title"),
  align: z.enum(["start", "middle", "end"]).optional().describe("Which part of the text sits at x: 'middle' (centred) unless you say otherwise; 'start' reads rightwards from x"),
});

export const icon = kind("icon", "A real thing drawn by name, as line art in its tone: a flame, pump, valve, radiator, truck, lungs. Use icons for the parts of a machine or a plant instead of labelled boxes", {
  id: shared.id,
  tone: shared.tone,
  hue: Hue,
  heat: Heat,
  rgb: Rgb,
  weight: shared.weight,
  opacity: shared.opacity,
  rotate: shared.rotate,
  label: shared.label,
  name: z
    .string()
    .refine(isIcon, { error: (iss) => unknownIcon(String(iss.input)) })
    .describe('Which icon, e.g. "gas-flame", "radiator", "valve", "water-heater", "truck". Find names with list_kits({ icons: "boiler" }): it lists the closest ten'),
  x: Num("Centre x"),
  y: Num("Centre y"),
  size: Num("Its width and height in the drawing's units; a sixth of the frame's short side unless you say otherwise").optional(),
});

const KeyMark = z.strictObject({
  mark: z.enum(MARKS).describe("What a cell with this symbol shows: 'dot', 'ring', 'slash' /, 'backslash' \\, 'cross' ×, 'fill' (a filled cell), 'letter' (the symbol itself, or `text`), 'none' (empty)"),
  tone: Tone.optional(),
  hue: Hue.describe("The real colour of this symbol's cells, e.g. 'red' for a pixel picture's apple: a 'fill' cell is then filled solid"),
  text: z.string().min(1).max(2).optional().describe("For mark 'letter': 1–2 characters to draw instead of the symbol, e.g. 'Kn'"),
  label: z.string().max(24).optional().describe("What the symbol means, e.g. 'purl'; for your legend and the AI's summary"),
});

export const grid = kind("grid", "A grid of square cells with symbols: a knitting chart, board, pixel picture, table or seating plan", {
  ...shared,
  x: Num("Left edge"),
  y: Num("Top edge with y down, bottom edge with yUp (like rect)"),
  cell: Num("Side of one square cell, in the drawing's units"),
  rows: z.number().int().min(1).max(40).describe("How many rows, up to 40"),
  cols: z.number().int().min(1).max(40).describe("How many columns, up to 40"),
  cells: z
    .array(z.string())
    .max(40)
    .optional()
    .describe("The symbols, one string per row from the top, one character per cell, e.g. ['..o.', '.o..']. Without a key, '.' and ' ' are empty and any other character is drawn as itself (K, Q, 7)"),
  key: z
    .record(z.string().length(1), KeyMark)
    .optional()
    .describe("What each symbol means and shows, e.g. {'.': {mark: 'none', label: 'knit'}, 'o': {mark: 'dot', label: 'purl'}}. With a key, every symbol in cells must be in it"),
  checker: z.boolean().optional().describe("Shades every other cell, like a chess board"),
  numbers: z.enum(["none", "rows", "cols", "both"]).optional().describe("Numbers along the edges, counted from the `from` corner: 'rows' beside the rows, 'cols' along the columns. None unless you say otherwise"),
  from: z.enum(CORNERS).optional().describe("The corner where row 1, column 1 is and where counting starts: 'top-left' (reading order) unless you say otherwise; knitting charts use 'bottom-right'"),
  snake: z.boolean().optional().describe("Counts back and forth: row 1 runs away from the `from` corner, row 2 comes back, as knitting and boustrophedon do"),
  shown: Num("How many cells are done, in counting order (see from, snake): done cells are tinted and the newest is accent. Make it live with a played value to work through the grid cell by cell; leave it out for a plain grid").optional(),
  row: Num("Highlights one row (1 = the first, from the `from` corner) with an accent band. Live to step a reading guide along").optional(),
  col: Num("Highlights one column, counted from the `from` corner").optional(),
});

const kindError = (nested: boolean) => ({ error: (iss: { code: string; input?: unknown }) => (iss.code === "invalid_union" ? unknownKind((iss.input as { kind?: unknown })?.kind, nested) : undefined) });

const groupFields = <C extends z.ZodTypeAny>(children: C) => ({
  ...shared,
  x: Num("Where the group's own origin is: children are placed relative to it, and it turns and scales about it. 0 unless you say otherwise").optional(),
  y: Num("The origin's y. 0 unless you say otherwise").optional(),
  scale: Num("Grows or shrinks the whole group about its origin: 1 is as drawn. Live to make it squeeze or pulse").optional(),
  children,
});

/** A group inside a group: leaves only. */
const Leaf = z.discriminatedUnion("kind", [rect, circle, line, arrowKind, path, text, icon], kindError(true));
export const innerGroup = kind("group", "Parts that move, turn, scale or fade together", groupFields(z.array(Leaf).max(80).describe("The parts, in the group's own units, drawn in order")));
export const Child = z.discriminatedUnion("kind", [rect, circle, line, arrowKind, path, text, icon, innerGroup], kindError(true));

export const group = kind("group", "Parts that move, turn, scale or fade together", groupFields(z.array(Child).max(80).describe("The parts, in the group's own units (relative to its x, y), drawn in order: later on top")));

export const handle = kind("handle", "Something the learner drags; it sets lesson values", {
  ...shared,
  x: Num('Where it is. Make it a bare value ({"=": "sx"}) to let the learner drag it sideways; a plain number fixes it in x. With around, the circle\'s centre is used instead').optional(),
  y: Num('Same for y: {"=": "sy"} drags up and down; a number fixes it, so y: 40 with a live x is a horizontal slider').optional(),
  around: XY.optional().describe("Moves on a circle round this centre instead (a dial, a clock hand): give r and a live angle"),
  r: Num("Radius of the circle for around").optional(),
  angle: Num('Where on the circle, in degrees from pointing right; {"=": "a"} lets the learner turn it').optional(),
  snap: z
    .union([z.number().positive(), z.string()])
    .optional()
    .describe("Snaps while dragging: a step in the drawing's units (or degrees with around), or a grid's id to snap to its cell centres and publish row and col"),
  children: z.array(Child).max(40).optional().describe("Shapes to grab and carry, relative to the handle (a person, a chess piece). Without children it's the standard draggable dot"),
});

const Reach = z.strictObject({
  id: shared.id,
  w: Num("Its length along the section, in the drawing's units"),
  floor: Num("Height of its bed above the section's base y"),
  level: Num('Height of its water surface above the base. Live to fill or drain it, e.g. {"=": "lvl"}; at or below the floor it is dry. Never drawn above its bank'),
  bank: Num("Height of the walls or banks that hold it: a lock chamber's walls, a canal's towpath. 4 above the highest level unless you say otherwise").optional(),
  label: shared.label,
});

const Gate = z.strictObject({
  id: shared.id,
  open: Num('0 shut to 1 open. Shut, it is a solid wall from its sill to above the banks; open, it fades to a dashed outline and the water joins through it. Live, e.g. {"=": "upOpen"}; open it only between equal levels').optional(),
  paddle: Num("0 to 1: how far the sluice at its foot is open. Water shows running through it from the higher side to the lower").optional(),
  head: z
    .union([z.boolean(), z.number()])
    .optional()
    .describe('Marks the level difference across the gate: a dashed line at the higher level, the gap between the levels, and an arrow for the push of the deeper water on the gate, which shrinks to nothing as the levels meet. true or 1 shows them, 0 hides them; live to show them only while the gap is the subject, e.g. {"=": "step2"}'),
  label: z.string().max(24).optional().describe("Its name, set just above the gate"),
});

export const section = kind("section", "A side-on cut through ground and water: canals and a lock, a dam, tanks joined by pipes, a flood barrier. The kit draws the ground, banks, water, gates and sills and every join between them", {
  id: shared.id,
  x: Num("Left end of the section"),
  y: Num("Its base: the bottom of the ground. Every height (floor, level, bank) is measured up from here. Use yUp: true"),
  reaches: z.array(Reach).min(1).max(6).describe("The bodies of water from left to right, side by side, each on its own floor at its own level, e.g. a lower canal, a lock chamber and an upper canal. Give each an id to focus it or point details at it"),
  gates: z
    .array(Gate)
    .max(5)
    .default([])
    .describe("One between each pair of reaches, in order (so one fewer than reaches). Each stands on the higher of the two floors, its sill, flush with the step"),
  thick: Num("How thick a gate is, in the drawing's units; about a fiftieth of the section's length unless you say otherwise").optional(),
});

export const Shape = z.discriminatedUnion("kind", [rect, circle, line, arrowKind, path, text, icon, group, handle, grid, section], kindError(false));

export type ShapeIn = z.output<typeof Shape>;
export type ChildShape = z.output<typeof Child>;
export type RectShape = z.output<typeof rect>;
export type CircleShape = z.output<typeof circle>;
export type LineShape = z.output<typeof line> | z.output<typeof arrowKind>;
export type PathShape = z.output<typeof path>;
export type TextShape = z.output<typeof text>;
export type IconShape = z.output<typeof icon>;
export type GridShape = z.output<typeof grid>;
export type GroupShape = z.output<typeof group> | z.output<typeof innerGroup>;
export type HandleShape = z.output<typeof handle>;
export type SectionShape = z.output<typeof section>;
export type KeyEntry = z.output<typeof KeyMark>;
