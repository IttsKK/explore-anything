// Shared lessons can come from anyone, so nothing a lesson says may run outside the scene sandbox.
// Puts HTML that would run in every name, label and sentence of every example, opens each one in
// the lesson window, and fails if any of it does.   (needs the dev server: pnpm dev:web)
// It takes minutes; SHARD=1/3 does every third example, to run parts side by side.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";
import { loadEngine, ROOT } from "./lib/engine.mjs";

const [part, of] = (process.env.SHARD ?? "1/1").split("/").map(Number);
const HTML = ["<img src=x onerror=pwned=1>", "$<img src=x onerror=pwned=1>$", "</text><script>pwned=1</script>", "<value>1</value>\" + (pwned=1) + \""];
const WORDS = new Set(["label", "text", "simplified", "title", "name", "caption", "detail", "note", "unit", "xLabel", "yLabel", "heading", "body", "sub", "legend", "prefix", "suffix"]);
await needServer(1420);
const { engine, kits } = await loadEngine();
const registry = new engine.Registry(kits);
const files = execFileSync("git", ["ls-files", "kits/*/examples/*.json", "docs/examples/*.json", "docs/figures/*.json"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n").filter((_, i) => i % of === part - 1);
const page = await openPage("http://localhost:1420/?view=demo&embed", { width: 1000, height: 700, scale: 1 });
let bad = 0, tried = 0, places = 0;
try {
  for (const file of files) for (const html of HTML) {
    const lesson = JSON.parse(readFileSync(join(ROOT, file), "utf8"));
    // One word at a time, keeping each only if the lesson is still one Explore Anything would accept.
    const spots = [];
    const walk = (o) => { if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) typeof v === "string" ? WORDS.has(k) && spots.push([o, k]) : walk(v); };
    walk(lesson.steps);
    const write = () => { let ws = engine.createWorkspace("<b>x</b><img src=x onerror=pwned=1>", lesson.plan, { figures: lesson.figures === true }); lesson.steps.forEach((s, i) => (ws = engine.writeStep(ws, ws.plan[i].id, s, registry).workspace)); return ws; };
    let ws;
    try { ws = write(); } catch { continue; }
    for (const [o, k] of spots) {
      const was = o[k];
      o[k] = html;
      try { ws = write(); places++; } catch { o[k] = was; }
    }
    ws = write();
    tried++;
    await page.evaluate(`delete window.pwned; exa.load(${JSON.stringify(ws)})`);
    for (const step of ws.plan) {
      await page.evaluate(`exa.handle({ op: "go_to_step", workspace: exa.workspace.id, step: ${JSON.stringify(step.id)} })`);
      await sleep(350);
    }
    await sleep(250);
    if (await page.evaluate("'pwned' in window || !!document.querySelector('img[src=x]')")) { bad++; console.log(`BAD ${file}: ${html} ran`); await page.evaluate("delete window.pwned"); }
  }
} finally {
  await page.close();
}
console.log(`${tried} hostile lessons, ${places} places tried, ${bad} got through.`);
process.exit(bad || !places ? 1 : 0);
