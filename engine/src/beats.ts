import { BEATS_LONGEST, ITEM_VERBS, VALUE_VERBS, beatsLength, splitTarget, timeBeats, type Beat, type BeatVerb, type Item, type Stage, type Workspace } from "@explore/protocol";
import type { Registry } from "./registry.ts";

/** What a beat's target names on the stage. */
export type BeatTarget =
  | { kind: "value"; name: string }
  | { kind: "item"; item: Item; verbs: readonly BeatVerb[] }
  | { kind: "part"; item: Item; part: string; verbs: readonly BeatVerb[] };

export type Resolved = BeatTarget | { kind: "formula"; name: string } | { kind: "ambiguous"; items: string[] } | { kind: "missing" };

/** The parts a component exposes in its current state, by id. */
export function partsOf(item: Item, registry: Registry): Record<string, readonly BeatVerb[]> {
  if (!registry.has(item.kind)) return {};
  const spec = registry.get(item.kind).spec;
  try {
    return spec.beats?.parts(item.state) ?? {};
  } catch {
    return {};
  }
}

/**
 * Finds what a beat names: a lesson value (for count and move), a component, or
 * one of a component's parts, written "item.part" or, when only one component
 * has it, just "part".
 */
export function resolveBeat(beat: Pick<Beat, "do" | "target">, stage: Stage, registry: Registry): Resolved {
  const { target } = beat;
  const wantsValue = VALUE_VERBS.includes(beat.do);
  if (wantsValue && target in stage.values) return { kind: "value", name: target };
  const item = stage.items.find((i) => i.id === target);
  if (item) return { kind: "item", item, verbs: ITEM_VERBS };
  if (target in stage.values) return { kind: "value", name: target };
  if (target in stage.formulas) return { kind: "formula", name: target };
  const { item: owner, part } = splitTarget(target);
  if (owner !== undefined) {
    const it = stage.items.find((i) => i.id === owner);
    const verbs = it && partsOf(it, registry)[part];
    return it && verbs ? { kind: "part", item: it, part, verbs } : { kind: "missing" };
  }
  const owners = stage.items.filter((i) => partsOf(i, registry)[part]);
  if (owners.length > 1) return { kind: "ambiguous", items: owners.map((i) => i.id) };
  const only = owners[0];
  return only ? { kind: "part", item: only, part, verbs: partsOf(only, registry)[part]! } : { kind: "missing" };
}

/** What beats can name on this stage, in a line or two, for an error message. */
export function beatTargets(stage: Stage, registry: Registry): string {
  const out: string[] = [];
  for (const item of stage.items) {
    const parts = Object.keys(partsOf(item, registry));
    const shown = parts.slice(0, 12).join(", ") + (parts.length > 12 ? ", …" : "");
    out.push(parts.length ? `${item.id} (whole), and its parts ${shown}` : `${item.id} (whole)`);
  }
  const values = Object.keys(stage.values);
  if (values.length) out.push(`values for count and move: ${values.join(", ")}`);
  return out.join("; ") || "nothing yet (add components first)";
}

export interface BeatCheck {
  issues: string[];
  warnings: string[];
}

/** Checks a step's beats against the stage they play on (after the step's changes). */
export function checkBeats(beats: readonly Beat[] | undefined, stage: Stage, registry: Registry): BeatCheck {
  const issues: string[] = [];
  const warnings: string[] = [];
  if (!beats?.length) return { issues, warnings };
  beats.forEach((b, i) => {
    const where = `beats[${i}]`;
    const r = resolveBeat(b, stage, registry);
    if (r.kind === "missing") return issues.push(`${where}.target: nothing called "${b.target}" on the stage. Beats can name ${beatTargets(stage, registry)}.`);
    if (r.kind === "ambiguous") return issues.push(`${where}.target: "${b.target}" is a part of ${r.items.join(" and ")}; say which, e.g. "${r.items[0]}.${b.target}".`);
    if (r.kind === "formula") return issues.push(`${where}.target: ${b.target} is a formula, worked out from values, so it can't be run itself. ${b.do === "count" || b.do === "move" ? "Count a value it follows; it climbs along." : "Name a component or a part."}`);
    if (r.kind === "value") {
      if (!VALUE_VERBS.includes(b.do)) return issues.push(`${where}: ${b.target} is a lesson value; a value can only count or move. To ${b.do} something, name a component or a part.`);
      const def = stage.values[r.name]!;
      if (b.from !== undefined && (b.from < def.min || b.from > def.max)) issues.push(`${where}.from: ${b.from} is outside ${r.name}'s range ${def.min} to ${def.max}.`);
      if ((b.from ?? def.min) === def.value) warnings.push(`${where}: ${r.name} already starts at ${def.value}, so there's nothing to ${b.do}. Give a 'from' it climbs from, or set ${r.name} in this step's changes.`);
      return;
    }
    if (b.from !== undefined) warnings.push(`${where}.from: only count and move use 'from'; it's ignored here.`);
    if (!r.verbs.includes(b.do)) {
      const name = r.kind === "part" ? `${r.part} (in ${r.item.id})` : `${r.item.id}, a whole component,`;
      warnings.push(`${where}: ${name} can't ${b.do}, so it will simply appear. It can: ${r.verbs.join(", ")}.`);
    }
  });
  const length = beatsLength(timeBeats(beats, stage.values));
  if (length > BEATS_LONGEST) warnings.push(`beats: they run ${length.toFixed(1)} s; keep a step's script to about 2–5 s (shorter 'for', or 'with: true' to run two together) so the learner isn't kept waiting.`);
  const named = beats.filter((b) => b.at === undefined && !b.with).length;
  if (beats.length > 1 && named === beats.length && beats.length > 8) warnings.push("beats: more than 8 in a row is a lot to watch; group parts that belong together with 'with: true'.");
  return { issues, warnings };
}

/**
 * Whether a step's beats play when it opens: only the first time the learner has
 * this version of it on screen. Going back, reopening the lesson or a step seen
 * before shows where they end; a rewrite or starting over plays them again.
 */
export function beatsPlay(ws: Workspace, id: string): boolean {
  const step = ws.steps[id];
  return !!step?.beats?.length && ws.viewed?.[id] !== step.revision;
}
