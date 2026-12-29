import { z } from "zod";

/** A change to a component, used by updates and by question feedback. */
export const Patch = z.object({
  id: z.string().describe("Component id"),
  state: z.record(z.string(), z.unknown()).optional().describe("Partial state, merged shallowly"),
  display: z.record(z.string(), z.unknown()).optional().describe("Partial display options"),
});
export type Patch = z.infer<typeof Patch>;
