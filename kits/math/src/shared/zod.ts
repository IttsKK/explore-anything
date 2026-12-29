import { z } from "zod";

export const Id = z.string().regex(/^[A-Za-z][\w']*$/, "Use a short name like P, A, u or v1");
export const Label = z.string().max(24);
export const Range = z
  .tuple([z.number(), z.number()])
  .refine(([a, b]) => a < b, "Range must be [min, max] with min < max");
export const Tone = z
  .enum(["ink", "accent", "accent-2", "muted", "ok", "warn"])
  .describe("Colour by meaning: 'ink' the main thing, 'accent' what's live or newest, 'accent-2' a second kind beside accent (supply against demand, the other curve), 'muted' context and old states, 'ok' right or reached, 'warn' wrong or a problem")
  .default("ink");

/** Reports duplicates in a list of ids. */
export function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}
