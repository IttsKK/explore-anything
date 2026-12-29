// Tap-size gate: every target a person presses or drags, in the lesson window and in kits, must take
// the press over a big enough area: 44×44 px at touch sizes (the window narrow, as on a phone or a
// tablet's split screen) and 24×24 px on a desktop window. The area is measured in the page, so an
// invisible hit circle or a `.exa-hit` halo counts (playtest/taps.js; kit-core's `minHit` and
// `.exa-hit` give a small visual a bigger area, docs/kits/style.md).
//
//   node scripts/taps.mjs [--kit flow] [--lesson my.json] [--only fridge] [--port 1420]
//
// Opens each example lesson (docs/examples, kits/*/examples) at 880×620 and 420×720 and measures
// every step as it opens. Needs the dev server. One browser at a time. Exits 1 if any target is small.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";
import { ROOT } from "./lib/engine.mjs";

/** [width, height, smallest area either way]. Below the stacking width (620) the window is touch-sized. */
export const TAP_SIZES = [[880, 620, 24], [420, 720, 44]];
export const measureTaps = readFileSync(new URL("./playtest/taps.js", import.meta.url), "utf8").trim().replace(/;$/, "");

/** What's too small on the page as it is now: lines like "420×720: button "Back" in steps panel is 36×30px (at least 44×44)". */
export async function smallTaps(page, [w, h, min], within) {
  const found = await page.evaluate(`(${measureTaps})(${min}, ${JSON.stringify(within ?? null)})`);
  const px = (n) => (n >= min ? `${min}+` : n);
  return found.map((t) => `${w}×${h}: ${t.name} takes presses over ${px(t.w)}×${px(t.h)}px (at least ${min}×${min})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const port = flag("--port", "1420");
  const kit = flag("--kit", "");
  const one = flag("--lesson", "");
  const only = flag("--only", "");
  const jsonIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => join(dir, f)) : []);
  const kitDirs = readdirSync(join(ROOT, "kits")).filter((id) => existsSync(join(ROOT, "kits", id, "examples")));
  const files = (one ? [one] : kit ? jsonIn(join(ROOT, "kits", kit, "examples")) : [...jsonIn(join(ROOT, "docs/examples")), ...kitDirs.flatMap((id) => jsonIn(join(ROOT, "kits", id, "examples")))]).filter((f) => basename(f).includes(only));
  if (!files.length) throw new Error("No lessons found.");
  await needServer(port);
  let bad = 0;
  for (const file of files) {
    const issues = new Set();
    for (const size of TAP_SIZES) {
      const page = await openPage(`http://localhost:${port}/?view=demo&panel=0&embed`, { width: size[0], height: size[1], scale: 1 });
      try {
        const lesson = JSON.parse(readFileSync(file, "utf8"));
        const errors = await page.evaluate(`(${write})(${JSON.stringify(lesson)})`);
        errors.forEach((e) => issues.add(`writing: ${e}`));
        const ws = await page.evaluate("JSON.stringify(window.exa.workspace)");
        for (const entry of JSON.parse(ws).plan) {
          await page.evaluate(`window.exa.load({ ...${ws}, at: ${JSON.stringify(entry.id)}, tasks: {} })`);
          await sleep(1400);
          for (const line of await smallTaps(page, size)) issues.add(line.replace(": ", `: ${entry.id}: `));
        }
      } catch (e) {
        issues.add(`couldn't finish: ${e.message}`);
      } finally {
        await page.close();
      }
    }
    // The same target on every step is one finding: say it once, with the steps.
    const merged = new Map();
    for (const line of issues) {
      const m = line.match(/^(\S+): (s\d+): (.*)$/);
      const key = m ? `${m[1]}: ${m[3]}` : line;
      merged.set(key, [...(merged.get(key) ?? []), ...(m ? [m[2]] : [])]);
    }
    const lines = [...merged].map(([k, steps]) => (steps.length ? `${k} [${steps.join(" ")}]` : k));
    bad += lines.length;
    console.log(lines.length ? `✗ ${basename(file)}\n  ${lines.join("\n  ")}` : `✓ ${basename(file)}`);
  }
  process.exit(bad ? 1 : 0);
}

/** Runs in the page: sends a lesson as the AI would (open, then each step); returns any errors. */
async function write(lesson) {
  const rt = window.exa;
  const errors = [];
  const opened = await rt.handle({ op: "open_workspace", title: lesson.title, plan: lesson.plan, ...(lesson.figures ? { figures: true } : {}), session: "taps" });
  if (!opened.ok) return [`open: ${opened.error.message}`];
  for (const [i, content] of lesson.steps.entries()) {
    const res = await rt.handle({ op: "write_step", workspace: rt.workspace.id, step: rt.workspace.plan[i].id, content });
    if (!res.ok) errors.push(`step ${i + 1}: ${res.error.message}`);
  }
  return errors;
}
