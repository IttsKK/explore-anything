import { AddItem, FormulaDef, Name, NumberFormat, StepInput, ValueDef, formulaParts, type Readout } from "@explore/protocol";
import { z } from "zod";

// Keep the MCP description short. Validate against the same schemas as ordinary
// changes without including the full schemas twice in every turn.
export const Scene = AddItem.pick({ id: true, kind: true, state: true, display: true }).extend({
  vary: z.record(Name, z.record(z.string(), z.unknown())).optional()
    .describe("Named controls, e.g. {p:{min:1,max:8,value:3,label:'Price'}} or {mode:{choices:['Off','On']}}."),
  measure: z.record(Name, z.union([z.string(), z.record(z.string(), z.unknown())])).optional()
    .describe("Readouts from kit outputs {gap:{property:'shortage',label:'Unmet demand'}} or formulas {cost:{expr:'p*3',label:'Total',format:'$0.00'}}. Quote as {gap} or {cost}."),
}).strict();

const Output = z.object({
  property: z.string().min(1),
  label: z.string().min(1).max(24).optional(),
  format: NumberFormat.optional(),
}).strict();

function control(raw: Record<string, unknown>) {
  const choices = raw.choices;
  if (!Array.isArray(choices)) return raw;
  const min = typeof raw.min === "number" ? raw.min : 0;
  const control = choices.length === 2 && min === 0 ? "toggle" : "choice";
  return { min, max: min + choices.length - 1, value: min, control, ...raw };
}

export function expandScene(scene: z.output<typeof Scene>, draft: StepInput): StepInput {
  const { vary, measure, ...item } = scene;
  const values = z.record(Name, ValueDef).parse(Object.fromEntries(
    Object.entries(vary ?? {}).map(([name, raw]) => [name, control(raw)])
  ));
  const controls = Object.keys(values);
  // Reserve a slot for playback before StepInput enforces the three-control limit.
  if (item.kind === "flow.distribution" && controls.length === 4 && controls.some(n => values[n]?.play)
      && Array.isArray(item.state.recipients)) {
    const handle = item.state.recipients.find(r => controls.includes(r?.share?.["="]));
    if (handle) controls.splice(controls.indexOf(handle.share["="]), 1);
  }
  const formulas: Record<string, FormulaDef> = {};
  const readouts: Readout[] = [];
  const links: NonNullable<StepInput["changes"]> = [];
  for (const [of, raw] of Object.entries(measure ?? {})) {
    if (Object.hasOwn(values, of)) throw new Error("Use distinct control and measurement names: " + of);
    if (typeof raw !== "string" && "property" in raw) {
      const { property, label, format } = Output.parse(raw);
      item.id ??= "source-" + of;
      // Binding sinks are never controls. Avoid imposing a domain-specific slider range.
      values[of] = { measured: true, min: 0, max: 1, value: 0, ...(format ? { format } : {}) };
      links.push({ do: "bind", binding: { from: { component: item.id, property }, to: { value: of } } });
      readouts.push({ of, label: label ?? of });
    } else {
      const formula = FormulaDef.parse(raw);
      formulas[of] = formula;
      readouts.push({ of, label: formulaParts(formula).label || of });
    }
  }
  const changes: NonNullable<StepInput["changes"]> = [];
  if (controls.length || readouts.length) changes.push({ do: "define", values, formulas });
  changes.push({ do: "add", items: [item] }, ...links, ...(draft.changes ?? []));
  return StepInput.parse({
    ...draft, changes,
    ...(draft.controls === undefined && controls.length && !draft.run ? { controls: controls.filter(n => !draft.locked?.includes(n)) } : {}),
    ...(draft.readouts === undefined && readouts.length ? { readouts } : {}),
  });
}
