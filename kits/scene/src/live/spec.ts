import { defineComponent } from "@explore/protocol";
import { z } from "zod";

/** Longer than this and the agent is redrawing what a toolbox should own. */
export const CODE_LIMIT = 16000;

export const live = defineComponent({
  type: "live",
  title: "Live scene",
  goodFor: ["a mechanism, simulation or crowd no kit already models", "things to click, brake, release, run again", "many objects acting on each other: cars, people, money, particles"],
  aliases: ["simulation", "simulate", "interactive", "custom", "agents", "queue", "traffic", "spread", "random", "lottery", "collision", "chain reaction", "feedback"],
  state: z.object({
    code: z.string().min(1).max(CODE_LIMIT * 1.5).describe("The scene's code. Written with write_step's live field, which checks it and wires its values"),
    params: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/), z.number()).default({}).describe("Lesson values the code reads as exa.v.<name>"),
    ranges: z.record(z.string(), z.object({ min: z.number().describe("Slider's lowest value"), max: z.number().describe("Slider's highest value"), step: z.number().optional().describe("Smallest move") })).default({}).describe("Filled in by write_step"),
    wide: z.boolean().optional().describe("Filled in by write_step: an explainer's picture, 800×400"),
  }),
  display: z.object({}),
  size: { cols: 4, rows: 4 },
  minWidth: 300,
  fills: true,
  aspect: 0.88,
  properties: { "*": { type: "number", description: "A number the code publishes with exa.out({name})" } },
  inputs: { "params.*": { type: "number", description: "A value the code reads" } },
  model: {
    models: "Whatever its code computes.",
    assumes: ["Say the simplifications in the step's text."],
    cannotShow: ["Anything its own rules leave out: a toy model isn't evidence about the real world."],
  },
  example: { code: 'const dot = exa.circle({ x: 60, y: 200, r: 14, fill: "accent" });\nexa.text("Drag me", { x: 250, y: 60 });\ndot.drag((x, y) => dot.set({ x, y }));', params: {} },
});
