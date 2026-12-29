// Replay captured drafts offline. This checks wiring, not appearance or teaching quality.
import { readFileSync } from "node:fs";
import { loadEngine } from "./lib/engine.mjs";

const { engine, kits, probe } = await loadEngine({probes:true});
const registry = new engine.Registry(kits);
if (!process.argv[2]) throw Error("Pass generated lesson JSON paths");
for (const file of process.argv.slice(2)) {
  const lesson = JSON.parse(readFileSync(file, "utf8"));
  console.log(file, lesson.fresh?.model ?? "fixture");
  let workspace = engine.createWorkspace(lesson.title, lesson.plan);
  let interactive = false;
  let repeated = 0;
  for (const [index, draft] of lesson.steps.entries()) {
    const id = workspace.plan[index].id;
    const result = engine.writeStep(workspace, id, draft, registry, true);
    workspace = result.workspace;
    const stage = engine.buildStage(workspace, id, registry);
    const { step } = result;
    if (step.task?.type === "choice" || step.task?.type === "predict") interactive = true;
    const changes = [];
    const goal = step.task?.type === "goal" ? step.task.when : null;
    const reported = new Set();
    let tested = false, met = false;
    // A draggable split can be the entire interaction. Sample its writable
    // lesson value even when the agent correctly omits a duplicate slider.
    const inputs = new Set(step.controls);
    for (const item of stage.items) {
      if (item.kind !== "flow.distribution") continue;
      for (const [path, name] of Object.entries(item.live ?? {})) {
        if (!/^recipients\.[^.]+\.share$/.test(path) || !stage.values[name] ||
            stage.values[name].measured || step.locked?.includes(name) ||
            stage.bindings.some(b => b.to.value === name)) continue;
        inputs.add(name);
      }
    }
    for (const name of inputs) {
      const def = stage.values[name];
      const samples = engine.sampleScopes(engine.modelOf(stage), [name]);
      const states = new Set();
      for (const sample of samples) {
        const { stage: moved } = engine.applyChanges(stage, [{do:"set",values:{[name]:sample[name]}}], registry);
        states.add(JSON.stringify(moved.items.map(item => item.state)));
        for (const item of moved.items.filter(i => i.kind === "flow.distribution")) {
          const outputs = probe(item.kind, item.state);
          if (typeof goal !== "string") continue;
          for (const {from,to} of moved.bindings) {
            if (from.component !== item.id || !to.value || !Number.isFinite(outputs[from.property])) continue;
            const model = engine.modelOf(moved);
            if (!engine.valuesUnder(goal, model).has(to.value)) continue;
            tested = true;
            met ||= model.test(goal)(model.evaluate({...sample,[to.value]:outputs[from.property]}));
          }
        }
        if (!goal || typeof goal === "string" || !goal.component || def.play) continue;
        const source = moved.items.find(item => item.id === goal.component);
        if (!source) continue;
        const values = probe(source.kind, source.state);
        if (!values || !(goal.property in values)) continue;
        const lookup = (id, key) => id === source.id ? values[key] ?? undefined : undefined;
        tested = true;
        met ||= engine.evaluatePredicate(goal, lookup);
        const note = step.notes.find(n => !n.when || engine.evaluateCondition(n.when,lookup,sample,engine.modelOf(moved)));
        if (note?.tone === "ok" && typeof note.when === "string" && !engine.evaluatePredicate(goal, lookup) && !reported.has(note)) {
          console.error(`Review ${id}: positive note "${note.tag}" at ${name}=${sample[name]} while ${goal.property}=${values[goal.property]} misses goal.`);
          reported.add(note);
          process.exitCode = 1;
        }
      }
      if (states.size > 1) interactive = true;
      changes.push(`${name}${def.play ? " (play)" : step.controls.includes(name) ? "" : " (direct split)"}: ${states.size} distinct component states`);
    }
    if (tested && !met) {
      console.error("No sampled setting met", goal.property ?? goal, "in", id, "— check the goal and range.");
      process.exitCode = 1;
    } else if (tested) console.log(" ", id, "confirmed reachable:", goal.property ?? goal);
    console.log(" ", id, changes.join(", ") || "no external controls");
    repeated = result.warnings.some(w => w.includes("doesn't change the visual or the controls")) ? repeated + 1 : 0;
    if (repeated === 2) {
      console.error("Review progression: three consecutive steps repeat the same picture and controls.");
      process.exitCode = 1;
    }
    for (const warning of result.warnings) console.log("   ",warning);
  }
  if (!interactive || lesson.steps.length !== lesson.plan.length) {
    console.error("Needs review: incomplete plan or no answer choices or sampled changes to component state. Check kit-native interactions separately.");
    process.exitCode = 1;
  }
}
