import type { ComponentSpec, KitManifest } from "@explore/protocol";
import { z } from "zod";

/** Explicit topics can specialize a field or add a narrower schema. */
export function authoringTopics(component: ComponentSpec): Record<string, z.ZodType> {
  const fields = component.state instanceof z.ZodObject ? component.state.shape : {};
  return { ...fields, ...component.authoring };
}

/** A JSON-friendly description of kits for the AI (list_kits). */
export function describeKits(kits: readonly KitManifest[], detail: "summary" | "compact" | "full", only?: string[]) {
  const asked = (kit: KitManifest, c: ComponentSpec) => !only || only.includes(`${kit.id}.${c.type}`) || only.includes(kit.id);
  // Asked about some components, only their kits come back, not every kit's overview again.
  return kits
    .filter((kit) => kit.components.some((c) => asked(kit, c)))
    .map((kit) => ({
      kit: kit.id,
      name: kit.name,
      goodFor: kit.goodFor,
      ...(detail !== "summary" && kit.teaching ? { teaching: kit.teaching } : {}),
      components: kit.components
        .filter((c) => asked(kit, c))
        .map((c) => {
          if (detail === "full") return describeComponent(kit, c);
          const summary = { kind: `${kit.id}.${c.type}`, title: c.title, goodFor: c.goodFor };
          if (detail === "summary") return summary;
          const schema = jsonSchema(c.state);
          const properties = (schema.properties ?? {}) as Record<string, { description?: string }>;
          return {
            ...summary,
            fields: Object.fromEntries(Object.entries(properties).map(([key, field]) => [key, field.description?.slice(0, 230) ?? ""])),
            required: schema.required ?? [],
            properties: Object.keys(c.properties),
            actions: Object.keys(c.actions ?? {}),
            model: c.model,
            ...(c.beats ? { beats: c.beats.describe } : {}),
            topics: Object.keys(c.authoring ?? authoringTopics(c)),
            ...(JSON.stringify(c.example).length <= 900 ? { example: c.example } : {}),
          };
        }),
    }));
}

/** How a lesson reads a component's properties: goals check them directly; readouts and formulas go through a bound value. */
const USING_PROPERTIES =
  'A goal checks one directly: "when": {"component": "<item id>", "property": "<name>", "op": "gt", "value": 5}. To show one in a readout or use it in a formula, bind it to a lesson value first: {"do": "bind", "binding": {"from": {"component": "<item id>", "property": "<name>"}, "to": {"value": "<value name>"}}}, then use the value.';

export function describeComponent(kit: KitManifest, c: ComponentSpec) {
  return {
    kind: `${kit.id}.${c.type}`,
    title: c.title,
    goodFor: c.goodFor,
    defaultSize: c.size,
    state: jsonSchema(c.state),
    display: jsonSchema(c.display),
    properties: c.properties,
    ...(Object.keys(c.properties).length ? { usingProperties: USING_PROPERTIES } : {}),
    actions: c.actions ?? {},
    ...(c.model ? { model: c.model } : {}),
    ...(c.beats ? { beats: c.beats.describe } : {}),
    example: c.example,
  };
}

/**
 * A schema as JSON Schema, as short as it can be: shapes used many times (sketch's shapes
 * inside groups inside frames) go into $defs once instead of being repeated, which cut
 * sketch.drawing from 93 KB to 20 KB. Small schemas stay inline, where refs only add length.
 */
export function jsonSchema(schema: z.ZodType) {
  const inline = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" });
  const shared = z.toJSONSchema(schema, { io: "input", unrepresentable: "any", reused: "ref" });
  return JSON.stringify(shared).length < JSON.stringify(inline).length ? shared : inline;
}
