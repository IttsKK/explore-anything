import type { ComponentSpec } from "@explore/protocol";
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { z } from "zod";
import { ROOT } from "./find.ts";

type Json = Record<string, unknown>;

/** Walks a JSON Schema, calling `visit` for every named property with its path. */
function walk(schema: unknown, path: string, visit: (name: string, prop: Json, path: string) => void): void {
  if (!schema || typeof schema !== "object") return;
  const s = schema as Json;
  for (const [name, prop] of Object.entries((s.properties as Record<string, Json> | undefined) ?? {})) {
    visit(name, prop, `${path}.${name}`);
    walk(prop, `${path}.${name}`, visit);
  }
  if (s.items) walk(s.items, `${path}[]`, visit);
  for (const key of ["anyOf", "oneOf", "allOf"]) for (const sub of (s[key] as unknown[] | undefined) ?? []) walk(sub, path, visit);
  if (s.additionalProperties && typeof s.additionalProperties === "object") walk(s.additionalProperties, `${path}.*`, visit);
}

const schemaOf = (t: z.ZodType) => z.toJSONSchema(t, { io: "input", unrepresentable: "any" });

/** Every field the AI can write says what it's for: the schema is the AI's only manual. */
export function undescribed(c: ComponentSpec): string[] {
  const out: string[] = [];
  const check = (name: string, prop: Json, path: string) => {
    const described = typeof prop.description === "string" && prop.description.length >= 8;
    // An enum whose own type carries the description (e.g. a shared Tone) counts.
    if (!described) out.push(path);
  };
  walk(schemaOf(c.state), "state", check);
  walk(schemaOf(c.display), "display", check);
  return out;
}

/** A description that names a default ("Defaults to accent") matches the schema's real default. */
export function wrongDefaults(c: ComponentSpec): string[] {
  const out: string[] = [];
  const check = (_name: string, prop: Json, path: string) => {
    const said = typeof prop.description === "string" ? prop.description.match(/^defaults? to ['"]?([\w.-]+)['"]?/i) : null;
    if (!said || !("default" in prop)) return;
    if (String(prop.default) !== said[1]) out.push(`${path}: says "defaults to ${said[1]}" but the default is ${JSON.stringify(prop.default)}`);
  };
  walk(schemaOf(c.state), "state", check);
  walk(schemaOf(c.display), "display", check);
  return out;
}

/** Colours are tone names from the theme, never free strings the AI could fill with hex. */
export function colourFields(c: ComponentSpec): string[] {
  const out: string[] = [];
  const check = (name: string, prop: Json, path: string) => {
    if (/^(colou?r|fill|stroke|background|bg|hex)$/i.test(name) && prop.type === "string" && !prop.enum) out.push(path);
  };
  walk(schemaOf(c.state), "state", check);
  walk(schemaOf(c.display), "display", check);
  return out;
}

/** The component's example is valid, and its display works with no options. */
export function exampleProblems(c: ComponentSpec): string[] {
  const out: string[] = [];
  const state = c.state.safeParse(c.example);
  if (!state.success) out.push(`example: ${state.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  const display = c.display.safeParse({});
  if (!display.success) out.push(`display needs defaults for everything: ${display.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  if (c.goodFor.length < 2) out.push("goodFor: give at least two uses, so the AI knows when to reach for it");
  if (c.minWidth > 360) out.push(`minWidth ${c.minWidth}: components must work from 360px wide or less`);
  return out;
}

const MAX_LINES = 300;
/** Files over the limit from before the pipeline, with how long they may be. */
const LONG: Record<string, number> = {
  "kits/diagram/src/scene/layout.ts": 360,
  "kits/math/src/shared/jsx/scene.ts": 360,
};

/** Small files, and no colours outside the theme. */
export function hygiene(files: string[]): string[] {
  const out: string[] = [];
  for (const file of files) {
    const rel = relative(ROOT, file);
    const text = readFileSync(file, "utf8");
    const lines = text.split("\n").length;
    if (lines > (LONG[rel] ?? MAX_LINES)) out.push(`${rel}: ${lines} lines; split it (the limit is ${MAX_LINES})`);
    if (/palette\.ts$/.test(rel)) continue; // reads the theme, with fallbacks
    if (rel === "kits/sketch/src/drawing/trueColour.ts") continue; // a lesson's own exact colour, when colour is the subject
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1").replace(/<!--[\s\S]*?-->/g, "");
    const colour = code.match(/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(|:\s*(white|black|red|blue|green|gray|grey)\s*[;}]/);
    if (colour) out.push(`${rel}: "${colour[0]}" — use the theme's --exa-* tokens`);
  }
  return out;
}
