import { HUES, isHue } from "@explore/kit-core";
import { z } from "zod";

/**
 * The fields every shape shares, and the small types shapes are made of. Every
 * number can be live ({"=": "…"}): the engine resolves it before the view sees it.
 */

export const TONES = ["ink", "accent", "accent-2", "muted", "ok", "warn", "hot", "warm", "cool", "cold"] as const;
export const KINDS = ["rect", "circle", "line", "arrow", "path", "text", "icon", "group", "handle", "grid", "section"] as const;

export const Id = z
  .string()
  .regex(/^[A-Za-z][\w-]*$/, "Use a short name like heart, valve1 or subject")
  .max(24)
  .describe("Names the shape, unique across the drawing. Give one to anything a later step changes or a value moves, so it glides instead of being redrawn, e.g. 'valve1'");

export const Tone = z
  .enum(TONES, { error: (iss) => (isHue(iss.input) ? `"${iss.input}" is a hue, not a tone: write hue: "${iss.input}" for a real thing's colour` : `Tones are ${TONES.join(", ")}; for a real thing's colour use hue (${HUES.join(", ")})`) })
  .describe("Colour by meaning: 'ink' the main thing, 'accent' what's live, chosen or newest, 'accent-2' a second kind beside accent (the reply to a request, the other species), 'muted' context and guides, 'ok' right or reached, 'warn' wrong or a problem; 'hot', 'warm', 'cool', 'cold' for temperature (a flame, ice). Defaults to ink");

export const Hue = z
  .enum(HUES, { error: () => `Hues are ${HUES.join(", ")}; for meaning use tone` })
  .optional()
  .describe("The colour the thing really is, instead of a tone: a red apple, green leaves, a blue sky, skin (skin-light, skin-mid, skin-deep), gold, silver or copper. Tone says what a part means; hue says what it looks like. With fill 'solid' the shape is painted in it. A group passes its hue to its parts");

export const Num = (what: string) => z.number().describe(what);
export const XY = z.tuple([z.number(), z.number()]).describe("A point [x, y] in the drawing's units");

export const Heat = z
  .number()
  .optional()
  .describe('Colours it by temperature instead of tone: 0 cold (blue), 1 hot (red), cool and warm between. Live to follow a value, e.g. a pipe by its water temperature: {"=": "(tR - 80) / 100"} puts 80–180 °F on the scale');

export const Rgb = z
  .tuple([z.number(), z.number(), z.number()])
  .optional()
  .describe('An exact screen colour [red, green, blue], each 0–255, only when colour itself is what the lesson teaches: a palette, mixing light, contrast. Each number can be live, e.g. [{"=": "r"}, {"=": "g"}, {"=": "b"}], so the colour follows a slider. Words in an rgb colour have no halo, so text on a coloured rect shows its true contrast. For a real thing\'s colour use hue; for meaning use tone');

/** The class that sets a part's --tone (theme/colours.css in kit-core): its hue if it has one, else its tone. */
export const colourClass = (st: { tone: string; hue?: string | undefined }) => (st.hue ? `hue-${st.hue}` : `t-${st.tone}`);

/** Shared style fields, spread into every kind that draws. */
export const shared = {
  id: Id.optional(),
  tone: Tone.optional(),
  hue: Hue,
  heat: Heat,
  rgb: Rgb,
  fill: z
    .enum(["none", "soft", "solid"])
    .optional()
    .describe("'soft' is a light wash of the tone (closed shapes have it unless you say otherwise), 'solid' is the tone itself (a dot, a filled bar), 'none' an outline only"),
  line: z
    .enum(["solid", "dashed", "none"])
    .optional()
    .describe("The outline: 'solid' for what is, 'dashed' for a guide, a reference or what it was, 'none' for a fill with no outline. Solid unless you say otherwise"),
  weight: z.enum(["fine", "normal", "bold"]).optional().describe("Outline weight: 'fine' for guides and detail, 'bold' for the main subject. Normal unless you say otherwise"),
  opacity: z.number().optional().describe('0 (hidden) to 1 (shown). Live to fade a shape in or out: {"=": "t > 2"} shows it once the value t passes 2'),
  rotate: z.number().optional().describe("Turns the shape about its centre, in degrees (clockwise with y down, anticlockwise with yUp)"),
  label: z.string().max(24).optional().describe("A few words naming the shape. The kit places it: inside if it fits, else beside it, clear of other things. Leave it off small parts"),
};

export const kindField = <K extends string>(kind: K, what: string) => z.literal(kind).describe(what);

export const ARROWS = ["none", "end", "start", "both"] as const;
export const SIZES = ["small", "normal", "large"] as const;
export const MARKS = ["none", "dot", "ring", "slash", "backslash", "cross", "fill", "letter"] as const;
export const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;

/** Words for unknown-field errors: what a field the AI reached for is called here. */
const COLOURISH = /^(colou?r|stroke|fill-?colou?r|background|bg|hex|hue|strokeColou?r|hsl|rgba?)$/i;
const COLOURS = `colours come from "tone": ${TONES.join(", ")}; or "hue" for a real thing's colour: ${HUES.join(", ")}; or, when colour itself is the subject, "rgb": [r, g, b], 0–255`;
export function unknownKey(kind: string, keys: readonly string[], fields: readonly string[]): string {
  const key = keys[0]!;
  if (COLOURISH.test(key)) return `"${key}" isn't a ${kind} field; ${COLOURS}`;
  if (/^(d|transform|viewBox|style|class|font|fontSize|strokeWidth|dash)$/i.test(key)) return `"${key}" isn't a ${kind} field: sketch draws from its own fields, not raw SVG or CSS. A ${kind} takes ${fields.join(", ")}`;
  if (key === "type" || key === "shape") return `Use "kind", not "${key}": kinds are ${KINDS.join(", ")}`;
  return `"${key}" isn't a ${kind} field; a ${kind} takes ${fields.join(", ")}`;
}

export function unknownKind(kind: unknown, nested: boolean): string {
  if (kind === "handle" && nested) return "Handles go at the top level, not inside a group or handle; put the handle in shapes and the parts it carries in its children";
  if (kind === "grid" && nested) return "Grids go at the top level, not inside a group or handle";
  if (kind === "section" && nested) return "Sections go at the top level, not inside a group or handle";
  if (kind === "group" && nested) return "Groups nest two deep at most";
  if (kind === "polygon" || kind === "polyline" || kind === "curve") return `Unknown kind "${kind}"; use "path" (with closed: true for a polygon). Kinds are ${KINDS.join(", ")}`;
  if (kind === "ellipse" || kind === "arc" || kind === "wedge" || kind === "ring") return `Unknown kind "${kind}"; use "circle": r: [rx, ry] for an ellipse, sweep for a wedge or arc, inner for a ring. Kinds are ${KINDS.join(", ")}`;
  if (kind === "image" || kind === "symbol" || kind === "emoji") return `Unknown kind "${kind}"; use "icon" with a name (find names with list_kits({ icons: "pump" })). Kinds are ${KINDS.join(", ")}`;
  if (kind === undefined) return `Each shape needs a "kind": ${KINDS.join(", ")}`;
  return `Unknown kind ${JSON.stringify(kind)}; kinds are ${KINDS.join(", ")}`;
}
