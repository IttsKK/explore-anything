// Play-tester: plays every step of every example lesson the way a person would, and
// reports what they'd notice (see playtest/probe.js for the checks). For each step it
//   1. opens the lesson there, as reopening the window would,
//   2. goes there from the step before, as Continue or the AI's go_to_step would
//      (and films it: a strip of frames to look over), and back from the step after,
//   1b. resizes the window there, from narrow to full screen and back (playtest/resize.mjs),
//      and again once it's answered: the visual, the step and its buttons never overlap or get cut off,
//   3. works it: answers the task, drags every slider end to end, presses play,
//      undoes everything and resets; then picks each wrong answer from a fresh start
//      (its picture, then the reveal after it).
//
// Lessons are the examples in docs/examples and kits/*/examples, or:
//   --kit flow                  one kit's examples          --lesson my.json   any lesson file
//   --workspace ~/.explore-anything/workspaces/ws-….json                 a saved lesson, as it was
// Options: [--only handshakes] [--size 880x620] [--narrow] [--dark] [--out .playtest] [--port 1420]
//
// Needs the dev server (`pnpm dev:web`), a local Chromium browser and, for the
// filmstrips, ImageMagick. Exits 1 if anything was found.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { dragHandles } from "./lib/drags.mjs";
import { needServer, openPage, sleep } from "./lib/browser.mjs";
import { exampleFiles } from "./lib/quality-inputs.mjs";
import { checkAnswered, checkResize } from "./playtest/resize.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const only = flag("--only", "");
const dark = args.includes("--dark");
const saved = flag("--workspace", "");
const out = flag("--out", ".playtest");
const sizes = [flag("--size", "880x620"), ...(args.includes("--narrow") ? ["420x720"] : [])].map((s) => s.split("x").map(Number));

/** When each filmstrip frame is taken, in ms after the step starts. */
const FILM = [0, 120, 300, 550, 900, 1500];
const WATCH_MS = 2000;

const port = flag("--port", "1420");
const kit = flag("--kit", "");
const one = flag("--lesson", "");

const probe = readFileSync(new URL("./playtest/probe.js", import.meta.url), "utf8");
const root = new URL("../", import.meta.url).pathname;
const files = saved || one ? [saved || one] : exampleFiles(root, kit);
const lessons = files.filter((f) => basename(f).includes(only));
if (!lessons.length) throw new Error(`No lessons found${kit ? ` in kits/${kit}/examples` : ""}${only ? ` matching "${only}"` : ""}.`);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const theme = dark ? "dark" : "light";
let found = 0;
let failed = 0;

await needServer(port);
for (const file of lessons) {
  for (const [width, height] of sizes) {
    const name = `${basename(file, ".json")}-${width}x${height}`;
    let issues = await playLesson(file, name, width, height);
    // The page reloaded under us (someone saved a file the dev server serves): play it again.
    for (let retry = 0; retry < 2 && issues.some((i) => /couldn't finish: (TypeError: Cannot read properties of undefined|Inspected target navigated|the page reloaded)|Unknown component kind .*Available: \.?$/.test(i)); retry++) {
      console.log(`… ${name}: the page reloaded mid-test (a file changed?); playing it again`);
      await sleep(3000);
      issues = await playLesson(file, name, width, height);
    }
    const unique = [...new Set(issues)];
    found += unique.length;
    if (unique.length) failed++;
    console.log(unique.length ? `✗ ${name}\n  ${unique.join("\n  ")}` : `✓ ${name}`);
  }
}
console.log(`\nFilmstrips: ${out}/`);
const attempted = lessons.length * sizes.length;
writeFileSync(join(out, "results.json"), JSON.stringify({ expected: attempted, attempted, passed: attempted - failed, failed, skipped: 0 }));
process.exit(found ? 1 : 0);

/** Plays one lesson at one size: opened at each step, arrived at, came back to, worked. Returns what it saw. */
async function playLesson(file, name, width, height) {
  const page = await openPage(`http://localhost:${port}/?view=demo&panel=0&theme=${theme}`, { width, height, dark, scale: 1 });
  const issues = [];
  const note = (where, list) => list.forEach((i) => issues.push(`${where}: ${i}`));
  try {
    await page.evaluate(probe);
    const data = JSON.parse(readFileSync(file, "utf8"));
    if (saved) await page.evaluate(`window.exa.load(${JSON.stringify(data.workspace)})`);
    else note("writing", await page.evaluate(`(${write})(${JSON.stringify(data)})`));
    await page.evaluate(`(async () => {
      const rt = window.exa;
      for (let i = 0; i < 100 && rt.workspace.plan.some((p) => !(p.id in rt.workspace.steps)); i++) await new Promise((r) => setTimeout(r, 100));
    })()`);
    const workspace = await page.evaluate("JSON.stringify(window.exa.workspace)");
    const plan = JSON.parse(workspace).plan;
    const viewedAll = Object.fromEntries(Object.entries(JSON.parse(workspace).steps).map(([id, s]) => [id, s.revision]));

    for (const [n, entry] of plan.entries()) {
      const where = `${entry.id} "${entry.title}"`;
      // 1. Opened there.
      await page.evaluate(`window.__lp.start(() => window.exa.load({ ...${workspace}, at: ${JSON.stringify(entry.id)}, tasks: {} }), ${WATCH_MS})`);
      note(`${where}, opened`, await page.evaluate("window.__lp.finish()"));
      note(`${where}, resized`, await checkResize(page, [width, height]));
      // 2. Arrived from the step before (from the last step, for the first), filmed.
      const from = plan[n === 0 ? plan.length - 1 : n - 1].id;
      await page.evaluate(`window.exa.load({ ...${workspace}, at: ${JSON.stringify(from)}, tasks: {} })`);
      await sleep(1500);
      await page.evaluate(`window.__lp.start(() => window.exa.handle({ op: "go_to_step", workspace: window.exa.workspace.id, step: ${JSON.stringify(entry.id)} }), ${WATCH_MS})`);
      const frames = [];
      const t0 = Date.now();
      for (const at of FILM) {
        await sleep(Math.max(0, at - (Date.now() - t0)));
        const file = join(out, `${name}-${entry.id}-${at}.png`);
        writeFileSync(file, await page.screenshot());
        frames.push(file);
      }
      note(`${where}, arrived`, await page.evaluate("window.__lp.finish()"));
      film(frames, join(out, `${name}-${entry.id}.png`));
      // 2b. Came back to it from the step after, as Back would.
      if (n + 1 < plan.length) {
        // Both steps seen already, as they would be: a step's beats don't play again.
        await page.evaluate(`window.exa.load({ ...${workspace}, at: ${JSON.stringify(plan[n + 1].id)}, tasks: {}, viewed: ${JSON.stringify(viewedAll)} })`);
        await sleep(1500);
        await page.evaluate(`window.__lp.start(() => window.exa.handle({ op: "go_to_step", workspace: window.exa.workspace.id, step: ${JSON.stringify(entry.id)} }), ${WATCH_MS})`);
        note(`${where}, came back`, await page.evaluate("window.__lp.finish()"));
      }
      // 3. Worked.
      note(`${where}, worked`, await page.evaluate("window.__lp.interact()"));
      note(`${where}, resized once worked`, await checkResize(page, [width, height]));
      // 3b. Every answer, from a fresh start: its picture, the reveal after a wrong one, and the step
      //     still fitting its panel once answered (the answers not chosen glide shut).
      const options = JSON.parse(workspace).steps[entry.id]?.task?.options ?? [];
      for (const [i, o] of options.entries()) {
        await page.evaluate(`window.exa.load({ ...${workspace}, at: ${JSON.stringify(entry.id)}, tasks: {} })`);
        await sleep(1200);
        if (!o.correct) note(where, await page.evaluate(`window.__lp.answer(${i})`));
        else await page.evaluate(`window.__lp.answer(${i})`);
        note(`${where}, answered ${i + 1}`, await checkAnswered(page));
      }
      // Then drag every handle for real, from the step as it opens.
      await page.evaluate(`window.exa.load({ ...${workspace}, at: ${JSON.stringify(entry.id)}, tasks: {} })`);
      await sleep(1500);
      note(where, await dragHandles(page));
      note(where, (await page.evaluate("window.__lp.errors()")).map((e) => `error: ${e}`));
    }
  } catch (e) {
    issues.push(`couldn't finish: ${e.message}`);
  } finally {
    await page.close();
  }
  return issues;
}

/** Runs in the page: sends a lesson as the AI would (open, then each step); returns any errors. */
async function write(lesson) {
  const rt = window.exa;
  const errors = [];
  const opened = await rt.handle({ op: "open_workspace", title: lesson.title, plan: lesson.plan, session: "playtest" });
  if (!opened.ok) return [`open: ${opened.error.message}`];
  for (const [i, content] of lesson.steps.entries()) {
    const res = await rt.handle({ op: "write_step", workspace: rt.workspace.id, step: rt.workspace.plan[i].id, content });
    if (!res.ok) errors.push(`step ${i + 1}: ${res.error.message} ${(res.error.issues ?? []).join("; ")}`);
  }
  return errors;
}

/** One strip per step change: the frames side by side, each marked with its time. */
function film(frames, to) {
  try {
    execFileSync("montage", [...frames.flatMap((f, i) => ["-label", `${FILM[i]}ms`, f]), "-tile", `${frames.length}x1`, "-geometry", "+4+4", "-pointsize", "14", to]);
    for (const f of frames) rmSync(f);
  } catch {
    // Without ImageMagick the frames stay as they are.
  }
}
