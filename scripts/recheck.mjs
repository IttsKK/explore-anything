// Runs the write-time check (kits/scene/src/live/check.ts) again over live lessons already written, to see what a
// change to the check now says about them: real problems, or noise.
//   PART=1/3 node scripts/recheck.mjs [--only err3] [--every 5] [--match "shows through"] [--dir kits/scene/review/lessons]
// Needs the dev server on 1420.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";
import { loadEngine, ROOT } from "./lib/engine.mjs";

const flag = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const [part, of] = (process.env.PART ?? "1/1").split("/").map(Number);
const only = flag("--only", ""), match = new RegExp(flag("--match", "."), "i");
const dir = join(ROOT, flag("--dir", "kits/scene/review/lessons"));
await needServer(1420);
const { engine, kits } = await loadEngine();
const registry = new engine.Registry(kits);
const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f.includes(only)).filter((_, i) => i % Number(flag("--every", "1")) === 0).filter((_, i) => i % of === part - 1);
const page = await openPage(`http://localhost:1420/?view=demo&lesson=fresh-scene-${files[0].slice(0, -5)}&embed`, { width: 880, height: 620, scale: 1 });
await sleep(1500);
let steps = 0, said = 0;
try {
  for (const f of files) {
    const script = JSON.parse(readFileSync(join(dir, f), "utf8"));
    let ws;
    try {
      ws = engine.createWorkspace(script.title, script.plan);
      for (const [i, draft] of script.steps.entries()) ws = engine.writeStep(ws, ws.plan[i].id, draft, registry, true).workspace;
    } catch (e) { console.log(`${f}: skipped, ${String(e.message).slice(0, 100)}`); continue; }
    for (const p of ws.plan) {
      const step = ws.steps[p.id];
      if (!step) continue;
      const stage = engine.buildStage(ws, p.id, registry);
      for (const item of stage.items.filter((i) => i.kind === "scene.live")) {
        const moved = step.controls.filter((n) => item.live?.[`params.${n}`] === n);
        const r = await page.evaluate(`import("/@fs${ROOT}kits/scene/src/live/check.ts").then(({ checkScene }) => checkScene({ state: ${JSON.stringify(item.state)}, moved: ${JSON.stringify(moved)}, format: (n, v) => String(v), at: document.querySelector(".exa") ?? document.body, text: ${JSON.stringify(step.text)}, reads: [] })).then((r) => ({ errors: r.errors, fix: r.fix, warnings: r.warnings, said: ${process.argv.includes("--said")} ? r.said : [] }))`);
        steps++;
        // Ours, not the lesson's: the runtime carries on when its own tidying fails, so it's only heard of here.
        for (const line of new Set(page.errors())) if (/Tidying slipped/.test(line)) { said++; process.exitCode = 1; console.log(`${f} ${p.id} OUR BUG: ${line}`); }
        for (const [kind, list] of Object.entries(r ?? {})) for (const line of list) if (match.test(line)) { said++; console.log(`${f} ${p.id} ${kind}: ${line.slice(0, 340)}`); }
      }
    }
  }
} finally { await page.close(); }
console.log(`TOTAL ${steps} steps in ${files.length} lessons, ${said} lines`);
