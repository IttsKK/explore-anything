// Dead fields: changes each field of a component's example between two steps, as a lesson
// would, and checks that the component visibly changes. A field the AI can set that changes
// nothing is either broken (a view that doesn't follow its state) or noise in the AI's manual.
// A kit can excuse a field, with the reason, in kits/<id>/test/unseen.json:
//   { "camera.photo": { "state.camera.iso": "only shows as grain at high values" } }
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sleep } from "./browser.mjs";
import { ROOT } from "./engine.mjs";

const MAX = 24;
const FRAME = "(() => { const r = document.querySelector('.stage .frame')?.getBoundingClientRect(); return r && { x: r.x, y: r.y, width: r.width, height: r.height }; })()";

/** Leaf numbers and booleans in the example, with a nearby valid value for each. */
function variants(spec) {
  const out = [];
  const walk = (value, path) => {
    if (out.length >= MAX * 3) return;
    if (Array.isArray(value)) value.forEach((v, i) => walk(v, [...path, i]));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, [...path, k]);
    else if (typeof value === "number" || typeof value === "boolean") out.push(path);
  };
  walk(spec.example, []);
  const found = [];
  for (const path of out) {
    const before = path.reduce((o, k) => o[k], spec.example);
    const tries = typeof before === "boolean" ? [!before] : [before * 1.5, before * 0.5, before + 1, before - 1, before + 0.1].filter((v) => v !== before);
    for (const v of tries) {
      const state = structuredClone(spec.example);
      path.slice(0, -1).reduce((o, k) => o[k], state)[path.at(-1)] = v;
      if (!spec.state.safeParse(state).success) continue;
      found.push({ path, before, after: v, patch: { [path[0]]: state[path[0]] } });
      break;
    }
    if (found.length >= MAX) break;
  }
  return found;
}

const show = (path) => `state.${path.map((k) => (typeof k === "number" ? `[${k}]` : k)).join(".").replace(/\.\[/g, "[")}`;
const excused = (kit, kind) => {
  const file = join(ROOT, "kits", kit, "test", "unseen.json");
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8"))[kind] ?? {}) : {};
};

/** Runs in a gallery page showing one component (`kind`). Returns its dead fields. */
export async function deadFields(page, kit, kind, spec) {
  const issues = [];
  const skip = excused(kit, kind);
  const ws = await page.evaluate("window.exa.workspace.id");
  const added = await page.evaluate(`window.exa.handle({ op: "add_steps", workspace: ${JSON.stringify(ws)}, titles: ["probe"] })`);
  if (!added.ok) return [`couldn't add a step to test fields: ${added.error.message}`];
  const [s1, s2] = JSON.parse(await page.evaluate("JSON.stringify(window.exa.workspace.plan.map((p) => p.id))"));
  const go = (step) => page.evaluate(`window.exa.handle({ op: "go_to_step", workspace: ${JSON.stringify(ws)}, step: ${JSON.stringify(step)} })`);
  await sleep(1200);
  const clip = await page.evaluate(FRAME);
  if (!clip) return ["no component frame to test fields on"];
  const base = await page.screenshot(clip);
  for (const v of variants(spec)) {
    const name = show(v.path);
    if (skip[name.replace(/\[\d+\]/g, "[]")] || skip[name]) continue;
    const id = await page.evaluate("window.exa.stage.items[0]?.id");
    const res = await page.evaluate(`window.exa.handle({ op: "write_step", workspace: ${JSON.stringify(ws)}, step: ${JSON.stringify(s2)}, content: { text: "probe", changes: [{ do: "update", patches: [{ id: ${JSON.stringify(id)}, state: ${JSON.stringify(v.patch)} }] }] } })`);
    if (!res.ok) continue;
    await go(s2);
    await sleep(1400);
    const now = await page.screenshot(clip);
    if (now.equals(base)) issues.push(`changing ${name} (${v.before} → ${v.after}) changed nothing visible`);
    await go(s1);
    await sleep(900);
  }
  return issues;
}
