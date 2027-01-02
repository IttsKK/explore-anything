import type { z } from "zod";
import type { BeatVerb } from "./beat.ts";
import type { Size } from "./region.ts";

/**
 * What a component honestly models. Required for anything that simulates or
 * approximates; shown to the AI and, on request, to the learner.
 */
export interface ModelStatement {
  models: string;
  assumes: string[];
  cannotShow: string[];
}

export type PropertyType = "number" | "string" | "boolean";

/**
 * A checkable property. Names may contain `*` as a whole path segment, e.g.
 * `points.*.x` matches `points.P.x`.
 */
export interface PropertySpec {
  type: PropertyType;
  description: string;
  /** True when the learner can place a prediction for it (predict-then-reveal). */
  predictable?: boolean;
}

/**
 * A state path that bindings may drive, e.g. "params.*.value" or "points.*.x".
 * Arrays are addressed by element id; `*` matches one whole segment.
 */
export interface InputSpec {
  type: PropertyType;
  description: string;
}

export interface ActionSpec {
  description: string;
  /** True when the action reveals an outcome, so it can close a prediction. */
  reveals?: boolean;
}

/**
 * The parts of a component a step's beats can name (a flow chart's nodes and
 * edges, a plot's curves and points), and what each can do. The view tags each
 * part's element with `data-part="<id>"`; the window does the animating.
 */
export interface BeatParts {
  /** Every part in this state, by id, with the verbs it plays. */
  parts(state: Record<string, unknown>): Record<string, readonly BeatVerb[]>;
  /** One line for the AI (list_kits): what the parts are called and what they do. */
  describe: string;
}

/** Pure, render-free description of a component. Shared by server and app. */
export interface ComponentSpec<S extends z.ZodType = z.ZodType, D extends z.ZodType = z.ZodType> {
  /** Local name within the kit, e.g. "plot". The full kind is "<kit>.<type>". */
  type: string;
  title: string;
  /** Short phrases that tell the AI when this component helps. */
  goodFor: string[];
  /** Search terms and synonyms for this component. */
  aliases?: string[];
  /** Names of the one real thing this component is, if it is one. A search that says one of them puts it first. */
  subject?: string[];
  state: S;
  display: D;
  /** Default footprint on the 4-column grid. */
  size: Size;
  /** Below this rendered width (px) the layout reflows instead of shrinking it. */
  minWidth: number;
  /** Height over width it reads best at. In a narrow, stacked window the stage gives it this when there's room. */
  aspect?: number;
  /** It fills the picture by itself, so adding one takes the place of any other that does. */
  fills?: boolean;
  properties: Record<string, PropertySpec>;
  actions?: Record<string, ActionSpec>;
  /** State paths other components can drive through bindings. */
  inputs?: Record<string, InputSpec>;
  model?: ModelStatement;
  /** Parts beats can name. Without it, beats can still make the whole component appear or highlight it. */
  beats?: BeatParts;
  /** Named parts of a complex state schema, fetched individually by authors. */
  authoring?: Record<string, z.ZodType>;
  /** A small, valid example state the AI can copy. */
  example: z.input<S>;
}

export interface KitManifest {
  /** Short id used as the kind prefix, e.g. "math". */
  id: string;
  name: string;
  /** Semver; recorded in saved workspaces so they stay portable. */
  version?: string;
  goodFor: string[];
  /**
   * How to teach with this kit, one short line each. Returned with component detail.
   */
  teaching?: string[];
  components: ComponentSpec[];
}

export function defineComponent<S extends z.ZodType, D extends z.ZodType>(spec: ComponentSpec<S, D>): ComponentSpec<S, D> {
  return spec;
}

export function defineKit(kit: KitManifest): KitManifest {
  for (const c of kit.components) {
    if (c.type.includes(".")) throw new Error(`Component type "${c.type}" must not contain "."`);
  }
  return kit;
}

export function kindOf(kit: KitManifest, component: ComponentSpec): string {
  return `${kit.id}.${component.type}`;
}

function matchPattern<T>(table: Record<string, T> | undefined, name: string): T | undefined {
  if (!table) return undefined;
  const exact = table[name];
  if (exact) return exact;
  const parts = name.split(".");
  for (const [pattern, value] of Object.entries(table)) {
    const pp = pattern.split(".");
    if (pp.length === parts.length && pp.every((p, i) => p === "*" || p === parts[i])) return value;
  }
  return undefined;
}

/** Finds the property spec a concrete property name matches, if any. */
export const matchProperty = (spec: ComponentSpec, name: string): PropertySpec | undefined => matchPattern(spec.properties, name);

/** Finds the input spec a concrete state path matches, if any. */
export const matchInput = (spec: ComponentSpec, path: string): InputSpec | undefined => matchPattern(spec.inputs, path);
