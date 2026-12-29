import { z } from "zod";
import { Binding } from "./binding.ts";
import { Patch } from "./patch.ts";
import { RegionRequest } from "./region.ts";
import { FormulaDef, Name, ValueDef } from "./scope.ts";

export const AddItem = z.object({
  id: z.string().regex(/^[A-Za-z][\w-]*$/).optional().describe("Your own id for later updates; generated if omitted"),
  kind: z.string().describe("Component kind, e.g. 'math.plot'"),
  region: RegionRequest.optional().describe("Where on the 4-column grid; omitted parts are chosen for you"),
  state: z.record(z.string(), z.unknown()).default({}).describe('Any number may be {"=": "formula"} to follow lesson values live'),
  display: z.record(z.string(), z.unknown()).default({}),
});
export type AddItem = z.infer<typeof AddItem>;

const SetValues = z.object({
  do: z.literal("set"),
  values: z.record(Name, z.union([z.number(), z.string().min(1).max(200)])).describe("New current values, as numbers or expressions over the values before: {p: 6} or {t: 'flight'}"),
});
const Update = z.object({ do: z.literal("update"), patches: z.array(Patch.extend({ region: RegionRequest.optional() })).min(1) });

/**
 * One change to what the lesson shows. A step's changes apply in order, all or
 * nothing; the visual at any step is the changes of every step up to it.
 */
export const Change = z.discriminatedUnion("do", [
  z.object({
    do: z.literal("define"),
    values: z.record(Name, ValueDef).optional().describe("Numbers the learner can change, with their range"),
    formulas: z.record(Name, FormulaDef).optional().describe("Numbers worked out from values, e.g. {qd: '100 + s - 10*p'}"),
  }),
  SetValues,
  z.object({ do: z.literal("add"), items: z.array(AddItem).min(1).max(8) }),
  Update,
  z.object({ do: z.literal("remove"), ids: z.array(z.string()).min(1) }),
  z.object({ do: z.literal("bind"), binding: Binding }),
  z.object({ do: z.literal("unbind"), id: z.string() }),
]);
export type Change = z.infer<typeof Change>;

/** A change shown for a moment, e.g. what a picked answer would mean: values and updates only. */
export const Overlay = z.discriminatedUnion("do", [SetValues, Update]);
export type Overlay = z.infer<typeof Overlay>;
