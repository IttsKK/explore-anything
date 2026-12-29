import { z } from "zod";

/**
 * A structured, validated check. The AI never writes check logic; it fills in
 * this vocabulary and the workspace evaluates it against live component values.
 */
export const Comparison = z.enum(["eq", "ne", "lt", "lte", "gt", "gte", "between"]);
export type Comparison = z.infer<typeof Comparison>;

export const Scalar = z.union([z.number(), z.string(), z.boolean()]);
export type Scalar = z.infer<typeof Scalar>;

export const Predicate = z
  .object({
    component: z.string().describe("Id of the component on the workspace"),
    property: z.string().describe("A checkable property the component exposes, e.g. 'points.P.slope'"),
    op: Comparison,
    value: Scalar,
    max: z.number().optional().describe("Upper bound, only for 'between'"),
    tolerance: z.number().min(0).optional().describe("Allowed numeric slack for 'eq'/'ne'; set it higher to be lenient"),
  })
  .refine((p) => p.op !== "between" || (typeof p.value === "number" && typeof p.max === "number"), {
    message: "'between' needs numeric 'value' and 'max'",
  });
export type Predicate = z.infer<typeof Predicate>;

/**
 * A test over the lesson's values ("abs(qs - qd) < 2", "p > 5 and s == 0"),
 * one predicate on a component's property, or several predicates that must all hold.
 */
export const Condition = z.union([
  z.string().min(1).max(200).describe("A test over lesson values, e.g. 'abs(qs - qd) < 2'"),
  Predicate,
  z.object({ all: z.array(Predicate).min(1) }),
]);
export type Condition = z.infer<typeof Condition>;

/** The component predicates in a condition (none when it's written over lesson values). */
export function predicatesOf(condition: Condition): Predicate[] {
  if (typeof condition === "string") return [];
  return "all" in condition ? condition.all : [condition];
}
