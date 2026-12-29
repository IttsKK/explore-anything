import { z } from "zod";

/**
 * A lesson's own state: named numbers the learner can change (values) and
 * numbers worked out from them (formulas). Text, readouts, goals and any
 * component field can refer to them by name, so one slider can move a whole
 * diagram and the words about it.
 */
export const Name = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Names use letters, digits and _, and start with a letter")
  .max(24);

export const NumberFormat = z
  .string()
  .max(24)
  .describe('How the number reads: "$0.00", "0 apples", "0.0°", "+0" (always signed). Digits after the point set the decimals.');

/**
 * A play button beside the value's slider: it runs from min to max over time.
 * Anything driven by it moves on its own, so a formula becomes a simulation.
 */
export const Play = z
  .object({
    seconds: z.number().positive().max(120).optional().describe("How long min to max takes; defaults to max − min (so a time value runs in real seconds)"),
    loop: z.boolean().default(false).describe("Start again from min at the end, e.g. for a turning wheel; otherwise it stops at max"),
  })
  .describe("Gives the value a play button that runs it from min to max: time in a motion, an angle turning, a wave travelling");
export type Play = z.infer<typeof Play>;

/** How long a played value takes to cross its range, in seconds. */
export function playSeconds(def: { min: number; max: number; play?: { seconds?: number } }): number {
  return def.play?.seconds ?? def.max - def.min;
}

/** The longest a lesson-run motion (an answer's picture, a reveal) takes; longer ones are sped up to fit. */
export const LONGEST_PLAY_MS = 6000;

export const CONTROLS = ["slider", "choice", "toggle", "stepper"] as const;

export const ValueDef = z
  .object({
    value: z.number(),
    /** Output from a component, with no authored slider domain. */
    measured: z.literal(true).optional(),
    min: z.number(),
    max: z.number(),
    step: z
      .number()
      .positive()
      .optional()
      .describe(
        "Only for things that come in whole units or fixed sizes (people, cups, gear teeth): the value lands on multiples of it. Leave it out for amounts (a price, a speed, a distance, a time): they slide smoothly and format rounds what's shown ('$0.00'). Choice, toggle and stepper move by 1",
      ),
    label: z.string().max(24).optional().describe("Shown beside its control, e.g. 'Price'"),
    format: NumberFormat.optional(),
    play: Play.optional(),
    control: z
      .enum(CONTROLS)
      .optional()
      .describe(
        "How the learner sets it, when it's in a step's controls: 'slider' (the default) for amounts; 'choice' to pick one of a few named options (a mode, a material, a scenario: values min, min+1, … named by choices); 'toggle' for on/off, 0 or 1 (show a force, turn on friction); 'stepper' for a whole count with − and + (people, layers, hops)",
      ),
    choices: z
      .array(z.string().min(1).max(20))
      .min(2)
      .max(6)
      .optional()
      .describe("Names for the values min, min + 1, … in order, for a 'choice' (e.g. ['Walk', 'Bike', 'Car'] with min 0, max 2) or a 'toggle' ([off, on], e.g. ['Hidden', 'Shown']). Text and readouts quoting the value show the name"),
  })
  .refine((v) => v.min < v.max && v.value >= v.min && v.value <= v.max, "A value needs min < max and min ≤ value ≤ max")
  .superRefine((v, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const whole = [v.min, v.max, v.value].every(Number.isInteger);
    if (v.control && v.control !== "slider" && !whole) issue(`A ${v.control} works on whole numbers: give whole min, max and value`);
    if (v.control === "toggle" && (v.min !== 0 || v.max !== 1)) issue("A toggle is 0 (off) or 1 (on): use min 0 and max 1");
    if (v.control === "choice" && !v.choices) issue("A choice needs choices: a name for each of min, min + 1, …, max");
    if (v.choices && v.choices.length !== v.max - v.min + 1) issue(`choices names each whole value from min to max: ${v.max - v.min + 1} names for ${v.min}…${v.max}, not ${v.choices.length}`);
    if (v.choices && v.control !== "choice" && v.control !== "toggle") issue("choices go with control 'choice' or 'toggle'");
    if (v.control === "choice" && v.play) issue("A choice can't play; use a slider or a stepper for something that runs");
  });
/**
 * A value's step: as written, else 1 for the controls that only take whole numbers, else
 * what its format shows when that's coarser than a hundredth of the range. A slider over
 * 1…49 shown as "0" moves in whole numbers, so the number on screen is the value used:
 * 26, not 25.9 shown as 26 while a formula works with 25.9. A played value stays smooth
 * (time shown as "0.0 s" still runs continuously).
 */
export const stepOf = (def: { step?: number; control?: (typeof CONTROLS)[number]; format?: string; min?: number; max?: number; play?: unknown }): number | undefined => {
  if (def.step !== undefined) return def.step;
  if (def.control && def.control !== "slider") return 1;
  if (def.play) return undefined;
  const shown = def.format ? formatStep(def.format) : undefined;
  return shown !== undefined && def.min !== undefined && def.max !== undefined && shown > (def.max - def.min) / 100 ? shown : undefined;
};

/** The smallest change a number format shows: 1 for "0 apples", 0.01 for "$0.00". */
function formatStep(format: string): number | undefined {
  const m = /([+]?)0(?:\.(0+))?/.exec(format.replace(/'([^']*)'/g, "$1"));
  return m ? 10 ** -(m[2]?.length ?? 0) / (format.startsWith("ratio:") ? 100 : 1) : undefined;
}
/** The name a choice or toggle gives a value, if it names it. */
export const choiceName = (def: { min: number; choices?: string[] }, v: number): string | undefined => def.choices?.[Math.round(v) - def.min];
export type ValueDef = z.infer<typeof ValueDef>;

const Expr = z.string().min(1).max(200);

export const FormulaDef = z.union([
  Expr.describe("Math over values and earlier formulas, e.g. '100 + s - 10*p'"),
  z.object({ expr: Expr, label: z.string().max(24).optional(), format: NumberFormat.optional() }),
]);
export type FormulaDef = z.infer<typeof FormulaDef>;

/** Formula source and formatting, whichever way it was written. */
export function formulaParts(def: FormulaDef): { expr: string; label?: string; format?: string } {
  return typeof def === "string" ? { expr: def } : def;
}

/**
 * Written in place of a number anywhere in a component's state: the field
 * follows the formula live. A bare value name ({"=": "p"}) also works the
 * other way: when the learner drags that field, the value changes.
 */
export const LIVE_KEY = "=";
export type LiveField = { [LIVE_KEY]: string };

export function isLiveField(v: unknown): v is LiveField {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  return keys.length === 1 && keys[0] === LIVE_KEY && typeof (v as LiveField)[LIVE_KEY] === "string";
}

/** What a lesson's values and formulas evaluate to right now. */
export type Scope = Record<string, number>;
