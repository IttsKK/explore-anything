import { z } from "zod";
import { defineComponent, defineKit, type KitManifest } from "./kit.ts";

/**
 * A kit at the concept stage, described for the AI before it's built: each planned
 * component is a prototype page (kits/<kit>/idea/<page>) drawn from a few named values.
 * Written as kits/<kit>/idea/kit.json. Development only: the review studio's fresh agents
 * teach with it, to see the lessons it leads to before anything is built.
 */
const Name = z.string().regex(/^[a-z][A-Za-z0-9]*$/, "Use a camelCase name");

export const ConceptKitFile = z.object({
  name: z.string().min(1),
  goodFor: z.array(z.string().min(1)).min(1),
  teaching: z.array(z.string().min(1)).optional(),
  components: z
    .array(
      z.object({
        type: z.string().regex(/^[a-z][a-z0-9]*$/),
        title: z.string().min(1),
        /** The prototype page, relative to the kit's idea folder. */
        page: z
          .string()
          .regex(/^[\w./-]+\.html$/)
          .refine((p) => !p.includes(".."), "Stay inside the idea folder"),
        goodFor: z.array(z.string().min(1)).min(1),
        /** What the page draws from, by name: what each means, its units and range, and its default. */
        values: z.record(Name, z.object({ type: z.enum(["number", "string", "boolean"]).default("number"), description: z.string().min(1) })),
        /** Numbers the page publishes, for goals and readouts. */
        publishes: z.record(Name, z.string().min(1)).default({}),
        size: z.object({ cols: z.number().int().min(1).max(4), rows: z.number().int().min(1).max(4) }).default({ cols: 4, rows: 3 }),
        /** Example values, as a lesson would write them (live formulas welcome). */
        example: z.record(Name, z.unknown()),
      }),
    )
    .min(1),
});
export type ConceptKitFile = z.input<typeof ConceptKitFile>;

const Scalar = { number: z.number(), string: z.string(), boolean: z.boolean() } as const;

/** The kit's manifest, as the AI and the lesson window see it: kind "<kit>.<type>", state { values, label }. */
export function conceptKit(id: string, file: unknown): KitManifest {
  const kit = ConceptKitFile.parse(file);
  return defineKit({
    id,
    name: kit.name,
    version: "0.0.0-concept",
    goodFor: kit.goodFor,
    ...(kit.teaching ? { teaching: kit.teaching } : {}),
    components: kit.components.map((c) => {
      const values = z
        .object(Object.fromEntries(Object.entries(c.values).map(([name, v]) => [name, Scalar[v.type].optional().describe(v.description)])))
        .strict()
        .default({})
        .describe('What it draws from, by name. Make them live ({"=": "f"}) so controls, plays and steps drive it; a bare value name also takes the learner\'s drags back');
      return defineComponent({
        type: c.type,
        title: c.title,
        goodFor: c.goodFor,
        state: z.object({ values, label: z.string().max(60).optional().describe("A short name for the visual, read out to screen readers") }),
        display: z.object({}),
        size: c.size,
        minWidth: 240,
        // Read as <item id>.<name>, like a built kit's properties ("path.spot").
        properties: Object.fromEntries(Object.entries(c.publishes).map(([name, description]) => [name, { type: "number" as const, description }])),
        inputs: Object.fromEntries(Object.entries(c.values).map(([name, v]) => [`values.${name}`, { type: v.type, description: v.description }])),
        // Live formulas ({"=": "f"}) stand in for values until the lesson runs.
        example: { values: c.example } as never,
      });
    }),
  });
}

/** Where each component's page is, by type, for the lesson window. */
export function conceptPages(id: string, file: unknown): Record<string, string> {
  return Object.fromEntries(ConceptKitFile.parse(file).components.map((c) => [c.type, `${id}/${c.page}`]));
}
