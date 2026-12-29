// Filmstrips of beats: plays every step that has beats the way a learner first meets
// it (arriving from the step before), with the beats' clock slowed so each frame can be
// looked at, then comes back to it from the step after, which must show the finished
// picture at once. One strip per step: frames every --every seconds of beat time.
//
//   node scripts/beats-film.mjs --lesson kits/flow/examples/fridge.json [--size 880x620] [--dark]
//        [--slow 4] [--every 0.25] [--reduced] [--out .playtest/beats] [--port 1420]
//
// Needs the dev server and ImageMagick (montage). Prints the strips it wrote.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const file = flag("--lesson", "");
if (!file) throw new Error("Give a lesson: --lesson kits/flow/examples/fridge.json");
const [width, height] = flag("--size", "880x620").split("x").map(Number);
const dark = args.includes("--dark");
const reduced = args.includes("--reduced");
const slow = Number(flag("--slow", "4"));
const every = Number(flag("--every", "0.25"));
const out = flag("--out", ".playtest/beats");
const port = flag("--port", "1420");
const theme = dark ? "dark" : "light";
const name = `${basename(file, ".json")}-${width}x${height}-${theme}${reduced ? "-reduced" : ""}`;
mkdirSync(out, { recursive: true });

await needServer(port);
const page = await openPage(`http://localhost:${port}/?view=demo&panel=0&theme=${theme}`, { width, height, dark, reduced, scale: 1 });
const strips = [];
const problems = [];
try {
  const lesson = JSON.parse(readFileSync(file, "utf8"));
  const errors = await page.evaluate(`(${write})(${JSON.stringify(lesson)})`);
  if (errors.length) throw new Error(errors.join("\n"));
  const ws = JSON.parse(await page.evaluate("JSON.stringify(window.exa.workspace)"));
  const fresh = (at) => JSON.stringify({ ...ws, at, tasks: {}, viewed: {} });
  for (const [n, entry] of ws.plan.entries()) {
    const step = ws.steps[entry.id];
    if (!step?.beats?.length) continue;
    // Arrive as a learner would: from the step before, or (the first step) by opening the lesson.
    const before = ws.plan[n - 1]?.id;
    if (before) {
      await page.evaluate(`window.exa.beats.slow = 1; window.exa.load(${fresh(before)})`);
      await until("!window.exa.beats.running");
      await sleep(400);
    }
    await page.evaluate(`window.exa.beats.slow = ${slow}`);
    const go = before ? `window.exa.handle({ op: "go_to_step", workspace: window.exa.workspace.id, step: ${JSON.stringify(entry.id)} })` : `window.exa.load(${fresh(entry.id)})`;
    const t0 = Date.now();
    await page.evaluate(go);
    const length = await page.evaluate("window.exa.beats.length");
    const frames = [];
    for (let t = 0; t <= length + 0.4; t += every) {
      await sleep(Math.max(0, t * 1000 * slow - (Date.now() - t0)));
      const shot = join(out, `${name}-${entry.id}-${t.toFixed(2)}.png`);
      writeFileSync(shot, await page.screenshot());
      frames.push([shot, `${t.toFixed(2)}s`]);
    }
    await until("!window.exa.beats.running");
    await page.evaluate("window.exa.beats.slow = 1");
    await sleep(300);
    const end = join(out, `${name}-${entry.id}-end.png`);
    writeFileSync(end, await page.screenshot());
    frames.push([end, "end"]);
    // Coming back from the step after: the finished picture, at once.
    const after = ws.plan[n + 1]?.id;
    if (after && ws.steps[after]) {
      await page.evaluate(`window.exa.load({ ...${fresh(after)}, viewed: ${JSON.stringify(Object.fromEntries(ws.plan.map((p) => [p.id, ws.steps[p.id]?.revision ?? 0])))} })`);
      await sleep(800);
      await page.evaluate(`window.exa.handle({ op: "go_to_step", workspace: window.exa.workspace.id, step: ${JSON.stringify(entry.id)} })`);
      await sleep(60);
      const back = join(out, `${name}-${entry.id}-back.png`);
      writeFileSync(back, await page.screenshot());
      frames.push([back, "back 60ms"]);
      if (await page.evaluate("window.exa.beats.running")) problems.push(`${entry.id}: beats replayed on going back`);
    }
    const strip = join(out, `${name}-${entry.id}.png`);
    execFileSync("montage", [...frames.flatMap(([f, label]) => ["-label", label, f]), "-tile", "6x", "-geometry", `${Math.round(width / 2)}x${Math.round(height / 2)}+4+4`, "-pointsize", "13", strip]);
    for (const [f] of frames) rmSync(f);
    strips.push(strip);
  }
  problems.push(...(await page.evaluate("window.__lp?.errors?.() ?? []")));
} finally {
  await page.close();
}
console.log(strips.join("\n"));
if (problems.length) console.log(`\n✗ ${problems.join("\n✗ ")}`);
process.exit(problems.length ? 1 : 0);

async function until(test, ms = 15000) {
  for (let t = 0; t < ms; t += 100) {
    if (await page.evaluate(test)) return;
    await sleep(100);
  }
}

/** Runs in the page: sends a lesson as the AI would (open, then each step); returns any errors. */
async function write(lesson) {
  const rt = window.exa;
  const errors = [];
  const opened = await rt.handle({ op: "open_workspace", title: lesson.title, plan: lesson.plan, session: "beats" });
  if (!opened.ok) return [`open: ${opened.error.message}`];
  for (const [i, content] of lesson.steps.entries()) {
    const res = await rt.handle({ op: "write_step", workspace: rt.workspace.id, step: rt.workspace.plan[i].id, content });
    if (!res.ok) errors.push(`step ${i + 1}: ${res.error.message} ${(res.error.issues ?? []).join("; ")}`);
  }
  return errors;
}
