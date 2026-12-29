import { z } from "zod";
import { Name } from "./scope.ts";

/**
 * A typed, declarative link: when a component's property changes, a lesson
 * value or another component's input follows. The optional map is a safe math
 * expression in `v` (e.g. "sin(v*pi/180)"), never code.
 */
export const Binding = z.object({
  id: z.string().optional(),
  from: z.object({
    component: z.string(),
    property: z.string().describe("A checkable property of the source, e.g. 'angles.A.degrees'"),
  }),
  to: z.union([
    z.object({
      component: z.string(),
      input: z.string().describe("A declared input of the target, e.g. 'params.a.value'"),
    }),
    z.object({ value: Name.describe("A lesson value to keep in step, e.g. 'm'") }),
  ]),
  map: z.string().max(120).optional().describe("Math in v applied on the way, e.g. 'v/10' or 'sin(v*pi/180)'"),
});
export type BindingInput = z.infer<typeof Binding>;
export type Binding = BindingInput & { id: string };
export type BindingTarget = BindingInput["to"];

export const targetsValue = (to: BindingTarget): to is { value: string } => "value" in to;
