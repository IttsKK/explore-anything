import { parse, type ParseResult } from "@babel/parser";
import { AddItem, Name, NumberFormat, StepInput, type ValueDef } from "@explore/protocol";
import { z } from "zod";
import { expandScene } from "./scene.ts";

/** A live scene as the agent writes it: code, the values it reads, and the numbers it reports. */
export const Live = z.object({
  id: z.string().max(24).default("scene"),
  code: z.string().min(1).max(16000).optional(),
  edits: z.array(z.object({ old: z.string().min(1), new: z.string() })).min(1).max(12).optional(),
  vary: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
  measure: z.record(z.string(), z.unknown()).optional(),
}).strict();
export type Live = z.infer<typeof Live>;

// The tool's schema stays short (it's in every request); names and shapes are checked here.
const Measures = z.record(Name, z.union([z.string(), z.object({ label: z.string().max(24).optional(), format: NumberFormat.optional(), expr: z.string().optional(), hidden: z.boolean().optional() }).strict()]));

/** What the agent last sent for each scene, so a fix is an edit and not the whole code again. */
export type LiveDrafts = Map<string, Sent>;
type Version = Pick<Live, "vary" | "measure"> & { code: string };
interface Sent extends Version {
  /** The step that put it on the stage. Sent again in another step, it changes there instead of being added twice. */
  added: string;
  /** What each step holds, so a fix to one starts from its own code and not a later step's. */
  steps: Record<string, Version>;
}
/** A mode the steps switch, not something to slide, even if the author forgot to say so. */
const MODE = /^(stage|step|mode|phase|part|scene|view)$/i;

/** Numbers above the picture when the author doesn't choose which. */
const MOST_READOUTS = 2;
const TICK = "__tick();";
type Node = { type: string; start?: number | null; end?: number | null; [key: string]: unknown };
const LOOPS = new Set(["ForStatement", "WhileStatement", "DoWhileStatement", "ForOfStatement", "ForInStatement"]);

/** Names that suggest the code is working round the runtime, and what to use instead. */
const INSTEAD: [RegExp, string][] = [
  [/\bsetInterval\s*\(|\bsetTimeout\s*\(/, "Use exa.loop or exa.tween for time: setTimeout and setInterval drift from the scene's clock and can't be checked."],
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket|\bimport\s*\(/, "A scene can't load anything from the network. Put the data in the code."],
  [/\bAudioContext\b/, "Use exa.sound (list_kits({component:\"Live.sound\"})): it only plays after a press, has a mute button and sounds the same in every lesson."],
  [/\bdocument\s*\./, "Draw with exa.* parts, not document: they carry Explore Anything's style."],
];

/** Checks the code parses, and gives every loop a guard so one that never ends stops with a message. */
export function guardLoops(code: string): { code: string; warnings: string[] } {
  let ast: ParseResult;
  try {
    ast = parse(`async (exa) => {${code}\n}`, { sourceType: "script", strictMode: true });
  } catch (e) {
    const { message, loc } = e as Error & { loc?: { line: number } };
    const line = loc && code.split("\n")[loc.line - 1]?.trim().slice(0, 100);
    throw new Error(`The code doesn't parse: ${message}${line ? `\n  ${line}` : ""}`);
  }
  const shift = "async (exa) => {".length;
  const puts: [number, string][] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object" || typeof (node as Node).type !== "string") return;
    const n = node as Node;
    if (LOOPS.has(n.type)) {
      const body = n.body as Node;
      if (body.type === "BlockStatement") puts.push([body.start! + 1, TICK]);
      else puts.push([body.start!, `{${TICK}`], [body.end!, "}"]);
    }
    for (const [key, child] of Object.entries(n)) if (key !== "loc" && key !== "tokens" && key !== "comments") visit(child);
  };
  visit(ast.program);
  let out = code;
  // Last first, so earlier places stay right. At one place, what was found later sits further in.
  for (const [at, text] of puts.map((p, i) => [...p, i] as const).sort((a, b) => b[0] - a[0] || b[2] - a[2])) out = out.slice(0, at - shift) + text + out.slice(at - shift);
  return { code: out, warnings: INSTEAD.filter(([found]) => found.test(code)).map(([, say]) => say) };
}

function edited(code: string, edits: NonNullable<Live["edits"]>): string {
  return edits.reduce((text, { old, new: next }, i) => {
    const times = text.split(old).length - 1;
    if (!times) {
      // The same edit sent again after the step was refused for something else is already in.
      if (next.trim() && text.includes(next)) return text;
      // Spacing copied a little differently still points at one place.
      const loose = new RegExp(old.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"), "g");
      if ([...text.matchAll(loose)].length === 1) return text.replace(loose, () => next);
    }
    if (times !== 1) throw new Error(`edits[${i}].old occurs ${times} times in the code; it must occur once. ${times ? "Include more around it." : "Copy it exactly from the code you last sent."}`);
    return text.replace(old, () => next);
  }, code);
}

/** Whether the code reads a value by its name, or goes through them all. */
const mentions = (code: string, name: string) => new RegExp(`\\b${name}\\b`).test(code) || /\bexa\.v\b(?!\s*\.)/.test(code);

/** Turns a live scene into ordinary lesson changes: values, the component, and its measurements bound to values. */
export function expandLive(live: Live, draft: StepInput, drafts: LiveDrafts, key: string, step = "s1", wide = false): { content: StepInput; warnings: string[] } {
  const last = drafts.get(key);
  if (live.code && live.edits) throw new Error("Send code or edits, not both.");
  if (!live.code && !live.edits) throw new Error("live needs code (or edits to the code you last sent).");
  if (live.edits && !last?.code) throw new Error(`No code sent yet for "${live.id}" in this conversation. Send the whole code.`);
  const again = !!last && last.added !== step;
  const from: Version | undefined = live.edits || again ? last?.steps[step] ?? last : undefined;
  const whole = {
    id: live.id,
    code: live.code ?? edited(from!.code, live.edits!),
    vary: from ? { ...from.vary, ...live.vary } : live.vary,
    measure: from ? { ...from.measure, ...live.measure } : live.measure,
  };
  const guarded = guardLoops(whole.code);
  // Kept even if the window then refuses the step: that's when an edit is worth most.
  const { code, vary: v, measure: m } = whole;
  const version: Version = { code, vary: v, measure: m };
  drafts.set(key, { ...version, added: last?.added ?? step, steps: { ...last?.steps, [step]: version } });

  const unseen = new Set<string>();
  const vary = Object.fromEntries(Object.entries(whole.vary ?? {}).map(([name, { hidden, ...def }]) => {
    const off = hidden ?? (MODE.test(name) && !def.label);
    // Left over from an earlier step's code: a slider this code never reads would move nothing.
    if (off || (again && !(name in (live.vary ?? {})) && !mentions(whole.code, name))) unseen.add(name);
    // A hidden value is a mode the steps switch: whole numbers land, never glide through 1.4.
    return [name, off && def.step === undefined && !def.choices ? { ...def, step: 1 } : def];
  }));
  const measure: Record<string, string | Record<string, unknown>> = {};
  const quiet = new Set<string>();
  for (const [name, raw] of Object.entries(Measures.parse(whole.measure ?? {}))) {
    if (name in vary) throw new Error(`"${name}" is in both vary and measure: a value is either set by the learner or reported by the scene.`);
    if (typeof raw === "string") measure[name] = raw;
    else {
      const { hidden: off, ...rest } = raw;
      // Left over, and the new code never reports it: it would stand there frozen at the last step's number.
      if (off || (again && !rest.expr && !(name in (live.measure ?? {})) && !mentions(whole.code, name))) quiet.add(name);
      measure[name] = rest.expr ? rest : { ...rest, property: name };
    }
  }
  const item = AddItem.pick({ id: true, kind: true, state: true, display: true }).parse({
    id: whole.id, kind: "scene.live",
    state: { code: guarded.code, params: Object.fromEntries(Object.keys(vary).map((n) => [n, { "=": n }])), ranges: {}, ...(wide ? { wide } : {}) },
  });
  const content = expandScene({ ...item, vary, measure }, draft);
  const defined = content.changes?.find((c) => c.do === "define");
  const values: Record<string, ValueDef> = defined?.do === "define" ? defined.values ?? {} : {};
  item.state.ranges = Object.fromEntries(Object.keys(vary).map((n) => {
    const { min, max, step, control } = values[n]!;
    return [n, { min, max, ...(step ?? (control && control !== "slider") ? { step: step ?? 1 } : {}) }];
  }));
  const add = content.changes?.find((c) => c.do === "add");
  if (add?.do === "add") add.items[0]!.state.ranges = item.state.ranges;
  let changes = content.changes;
  if (again) {
    // Already there: its code changes, what it had keeps its place, and only new names are defined.
    const before = last.steps[last.added]!;
    const same = (n: string) => JSON.stringify(whole.vary?.[n]) === JSON.stringify(before.vary?.[n]);
    const [had, bound] = [new Set(Object.keys(before.vary ?? {})), new Set(Object.keys(before.measure ?? {}))];
    const fresh = (names: Record<string, unknown> = {}) => Object.fromEntries(Object.entries(names).filter(([n]) => (n in (live.vary ?? {}) || !had.has(n) || (n in (whole.vary ?? {}) && !same(n))) && !bound.has(n)));
    changes = changes?.flatMap((c): NonNullable<StepInput["changes"]> => {
      if (c === defined) return [{ ...defined, values: fresh(defined.values), formulas: fresh(defined.formulas) } as typeof c];
      if (c === add) return [{ do: "update", patches: [{ id: whole.id, state: item.state }] }];
      if (c.do === "bind" && c.binding.from.component === whole.id && bound.has(String((c.binding.to as { value?: string }).value))) return [];
      return [c];
    });
  }
  // Left out, readouts are what the scene measures. A scene for a whole lesson measures more than one step explains.
  const shown = content.readouts?.filter((r) => !quiet.has(r.of)) ?? [];
  const spare = draft.readouts === undefined ? shown.splice(MOST_READOUTS) : [];
  const warnings = spare.length ? [...guarded.warnings, `This step shows ${shown.map((r) => r.of).join(" and ")} above the picture; ${spare.map((r) => r.of).join(", ")} left out so it isn't a wall of numbers. Choose with readouts:[{label, of}], in the step that explains each`] : guarded.warnings;
  return {
    content: {
      ...content,
      ...(changes ? { changes } : {}),
      ...(draft.controls === undefined && content.controls ? { controls: content.controls.filter((n) => !unseen.has(n)) } : {}),
      ...(draft.readouts === undefined && content.readouts ? { readouts: shown } : {}),
    },
    warnings,
  };
}
