import { buildStage, createWorkspace, Registry, ScopeModel, setPath, writeStep } from "@explore/engine";
import type { Stage, StepDraft } from "@explore/protocol";
import camera from "../src/manifest.ts";
import { photoFacts } from "../src/photo/facts.ts";
import { compose } from "../src/photo/layers.ts";
import { BACKDROP } from "../src/photo/backdrops.ts";
import type { PhotoState } from "../src/photo/spec.ts";
import { lens } from "../src/shared/optics.ts";

/**
 * Photo checks a learner would notice, at every end of a step's levers.
 * Used by the kit's tests on its example lessons, so a lesson that turns white
 * at f/1.4, black at f/16 or cuts a head off fails before anyone sees it.
 */
export interface Lesson {
  title: string;
  plan: string[];
  steps: StepDraft[];
}

export const registry = new Registry([camera]);

/** Writes the lesson as the AI would and returns the stage at each step. */
export function stages(lesson: Lesson): Stage[] {
  let ws = createWorkspace(lesson.title, lesson.plan);
  return lesson.steps.map((step, i) => {
    const id = ws.plan[i]!.id;
    ws = writeStep(ws, id, step, registry).workspace;
    return buildStage(ws, id, registry);
  });
}

export interface Shot {
  /** "default", or "D=min" / "D=max". */
  at: string;
  facts: Record<string, unknown>;
  /** Share of the frame's width each subject covers, 0–1. */
  cover: Record<string, number>;
  /** Ids of the subjects that are people. */
  people: string[];
}

const W = 600;
const H = 400;

/** Each camera.photo on the stage, drawn with the controls at default, then each control at its min and max. */
export function sweep(stage: Stage, controls: readonly string[]): Shot[] {
  const model = new ScopeModel(stage.values, stage.formulas);
  const settings: [string, Record<string, number>][] = [["default", {}]];
  for (const c of controls) {
    const def = stage.values[c];
    if (!def) continue;
    settings.push([`${c}=min`, { [c]: def.min }], [`${c}=max`, { [c]: def.max }]);
  }
  const shots: Shot[] = [];
  for (const [at, set] of settings) {
    const scope = model.evaluate(set);
    for (const item of stage.items.filter((i) => i.kind === "camera.photo")) {
      let state: Record<string, unknown> = item.state;
      for (const [path, expr] of Object.entries<string>(item.live ?? {})) state = setPath(state, path, model.expression(expr)(scope));
      const parsed = registry.get(item.kind).spec.state.safeParse(state);
      if (!parsed.success) throw new Error(`${item.id} at ${at}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      const s = parsed.data as PhotoState;
      const light = s.light ?? BACKDROP[s.backdrop].light;
      const L = lens(s.camera);
      const scene = compose({ camera: s.camera, subjects: s.subjects, backdrop: s.backdrop, light }, L, W, H);
      const cover = Object.fromEntries(scene.placed.map((p) => [p.id, Math.max(0, Math.min(p.box.r, W) - Math.max(p.box.l, 0)) / W]));
      const people = s.subjects.filter((x) => x.kind === "person").map((x) => x.id);
      shots.push({ at: `${item.id} ${at}`, facts: photoFacts(L, s.camera, light, s.subjects, scene.placed, scene.frame), cover, people });
    }
  }
  return shots;
}

/**
 * What a learner would see as broken, for a step that isn't about brightness:
 * the meter off by more than a stop, a person's head cut off, a person filling
 * the frame so no background shows, or no background subject in the picture.
 */
export function portraitProblems(shots: Shot[]): string[] {
  const out: string[] = [];
  for (const { at, facts, cover, people } of shots) {
    const E = facts.exposure as number;
    if (Math.abs(E) > 1) out.push(`${at}: exposure ${E > 0 ? "+" : ""}${E} stops (washed out or dark); drive the shutter from the f-number`);
    for (const id of people) {
      if (facts[`subjects.${id}.topInFrame`] !== true) out.push(`${at}: ${id}'s head is cut off`);
      if (cover[id]! > 0.6) out.push(`${at}: ${id} covers ${Math.round(cover[id]! * 100)}% of the width; no background shows`);
    }
    const background = Object.keys(cover).filter((id) => !people.includes(id));
    if (background.length && !background.some((id) => facts[`subjects.${id}.inFrame`] === true)) out.push(`${at}: nothing behind the subject is in the picture`);
  }
  return out;
}
