// Label gate for the maths kit: labels must stay whole and calm while values move and the
// window changes size. For every maths lesson (docs/examples, kits/math/examples and the
// lessons agents wrote, kits/math/review/lessons), at each step that draws a maths component:
//   1. sweeps every control end to end and back twice: as a quick drag, and a step at a time,
//      resting at each value as a hand on a stepped slider does (labels settle at every rest);
//   2. shifts the layout a few pixels (as the step text reflowing does): labels must stay put;
//   3. resizes the window: wide, narrow (420), full screen, and back;
// and fails when
//   - clipped: a label is cut off: outside its board, or outside anything around it that
//     hides overflow (its frame, the stage), at any moment;
//   - jumpy: a label changes spot more than MAX_SWITCHES times in one pass, end to end (a
//     label that's fine keeps its spot: see kits/math/src/shared/jsx/choose.ts), or at all
//     when the layout shifts a few pixels;
//   - flicks: a label goes back to the spot it left less than a second before;
//   - flashes: the axes' numbers or names change colour or place, in any frame, while a control
//     moves (they never depend on values; a board rebuilt mid-drag once had them flash ink and
//     fade back, and sit half their size off for a frame);
//   - floating: a label named in HIDDEN shows (a curve's name when it lies exactly under another).
// Screenshots of each step at rest and mid-sweep go to --out.
//
//   node scripts/labels.mjs [--only supply,area] [--dark] [--out .labels] [--port 1420]
// Needs the dev server (`pnpm dev:web`) and a local Chromium browser. Exits 1 if anything was found.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const only = flag("--only", "");
const dark = args.includes("--dark");
const out = flag("--out", ".labels");
const port = flag("--port", "1420");

/**
 * One pass of a control, end to end, may move a label this many times; more is labels hopping about.
 * Some moves are forced: on a guide line that both of a market's points slide along, every spot
 * is crossed by a point and its name at some value.
 */
const MAX_SWITCHES = 4;
/** Window sizes to check at rest, in order: the narrowest the window goes, and a full screen. */
const SIZES = [[880, 620], [420, 720], [1440, 900], [880, 620]];
/** Labels that must not show at a step: lesson file (no .json) → step number → texts. */
const HIDDEN = { "owner-supply-labels": { 9: ["Old demand"], 10: ["Old demand"] } };

const root = new URL("../", import.meta.url).pathname;
const jsonIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => join(dir, f)) : []);
const files = [...jsonIn(join(root, "docs/examples")), ...jsonIn(join(root, "kits/math/examples")), ...jsonIn(join(root, "kits/math/review/lessons"))];
const lessons = files.filter((f) => only.split(",").some((o) => basename(f).includes(o)) && readFileSync(f, "utf8").includes('"math.'));
if (!lessons.length) throw new Error(`No maths lessons found${only ? ` matching "${only}"` : ""}.`);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await needServer(port);


/** A page reloading under the gate (someone saved a file the dev server serves). */
const RELOADED = /navigated|Unknown component kind|reading .(boards|spots|sweep|clipped|shows|load).|Execution context was destroyed/;

async function check(file, name) {
  const [w0, h0] = SIZES[0];
  const issues = [];
  let page;
  let ws;
  const lesson = JSON.parse(readFileSync(file, "utf8"));
  const open = async () => {
    await page?.close();
    page = await openPage(`http://localhost:${port}/?view=demo&panel=0&theme=${dark ? "dark" : "light"}`, { width: w0, height: h0, dark, scale: 1 });
    await page.evaluate(PROBE);
    // Kits load on their own after the page: give them a moment before writing.
    await sleep(2500);
    const errors = await page.evaluate(`(${write})(${JSON.stringify(lesson)})`);
    ws = JSON.parse(await page.evaluate("JSON.stringify(window.exa.workspace)"));
    return errors;
  };
  try {
    for (const e of await open()) issues.push(`writing: ${e}`);
    for (const n of ws.plan.keys()) {
      // A reload mid-step: open the lesson again and check this step again.
      for (let attempt = 0; ; attempt++) {
        const found = [];
        try {
          await checkStep(page, ws, n, name, found);
          issues.push(...found);
          break;
        } catch (e) {
          if (attempt >= 4 || !RELOADED.test(e.message)) throw e;
          console.log(`… ${name} step ${n + 1}: the page reloaded mid-check; checking it again`);
          await sleep(3000);
          await open();
        }
      }
    }
    for (const e of page.errors()) issues.push(`error: ${e}`);
  } catch (e) {
    issues.push(`couldn't finish: ${e.message}`);
  } finally {
    await page?.close();
  }
  return issues;
}

/** Checks one step: whole labels at rest, controls swept, the layout shifted, the window resized. */
async function checkStep(page, ws, n, name, issues) {
  const [w0, h0] = SIZES[0];
  const entry = ws.plan[n];
  const step = ws.steps[entry.id];
  if (!step) return;
  const where = `step ${n + 1} "${entry.title}"`;
  const note = (list) => list.forEach((i) => issues.push(`${where}: ${i}`));
  await page.resize(w0, h0);
  await page.evaluate(`window.exa.load({ ...${JSON.stringify(ws)}, at: ${JSON.stringify(entry.id)}, tasks: {} })`);
  await sleep(1600);
  if (!(await page.evaluate("window.__ll.boards()"))) return;
  note(await page.evaluate("window.__ll.clipped()"));
  for (const text of HIDDEN[name]?.[n + 1] ?? []) if (await page.evaluate(`window.__ll.shows(${JSON.stringify(text)})`)) note([`floating: "${text}" shows, though its curve lies under another`]);
  writeFileSync(join(out, `${name}-s${n + 1}.png`), await page.screenshot());
  // 1. Every control, end to end and back.
  for (const control of step.controls ?? []) for (const stepped of [false, true]) {
    const swept = await page.evaluate(`window.__ll.sweep(${JSON.stringify(control)}, ${stepped})`);
    if (!swept) continue;
    const how = `${stepped ? "stepping" : "dragging"} ${control}`;
    note(swept.clipped.map((c) => `while ${how}: ${c}`));
    note(swept.bounced.map((label) => `flicks: "${label}" went back to the spot it had just left, ${how} (${swept.moves[label].join(", ")})`));
    note(swept.flashes.map((f) => `flashes: ${f}, ${how}`));
    for (const [both, count] of Object.entries(swept.switches)) {
      const [, label, dir] = both.match(/^(.*) (up|down)$/);
      if (count > MAX_SWITCHES) note([`jumpy: "${label}" changed spot ${count} times ${how} ${dir} (${swept.moves[label].join(", ")})`]);
    }
    writeFileSync(join(out, `${name}-s${n + 1}-${control}.png`), await page.screenshot());
  }
  // 2. The layout shifting a little (the step text reflowing, a panel opening): labels stay where they are.
  const before = await page.evaluate("window.__ll.spots()");
  for (const [dw, dh] of [[0, -40], [-30, 0], [0, 30], [0, 0]]) {
    await page.resize(w0 + dw, h0 + dh);
    await sleep(500);
  }
  const after = await page.evaluate("window.__ll.spots()");
  const shifted = Object.keys(before).filter((k) => k in after && after[k] !== before[k]);
  if (shifted.length) note([`jumpy: ${shifted.map((k) => `"${k}"`).join(", ")} moved when the layout shifted a few pixels`]);
  // 3. The window, from wide to narrow and back.
  for (const [w, h] of SIZES.slice(1)) {
    await page.resize(w, h);
    await sleep(700);
    note((await page.evaluate("window.__ll.clipped()")).map((c) => `at ${w}×${h}: ${c}`));
    if (w !== w0) writeFileSync(join(out, `${name}-s${n + 1}-${w}.png`), await page.screenshot());
  }
}

/** Runs in the page: sends a lesson as the AI would (open, then each step); returns any errors. */
async function write(lesson) {
  const rt = window.exa;
  const errors = [];
  const opened = await rt.handle({ op: "open_workspace", title: lesson.title, plan: lesson.plan, session: "labels" });
  if (!opened.ok) return [`open: ${opened.error.message}`];
  for (const [i, content] of lesson.steps.entries()) {
    const res = await rt.handle({ op: "write_step", workspace: rt.workspace.id, step: rt.workspace.plan[i].id, content });
    if (!res.ok) errors.push(`step ${i + 1}: ${res.error.message}`);
  }
  for (let i = 0; i < 100 && rt.workspace.plan.some((p) => !(p.id in rt.workspace.steps)); i++) await new Promise((r) => setTimeout(r, 100));
  return errors;
}

/** Runs in the page: finds maths labels, checks they're whole, sweeps controls counting spot changes. */
const PROBE = `(() => {
  if (window.__ll) return;
  const LABELS = ".exa-name, .exa-math, .exa-point, .exa-value, .exa-note, .exa-axis, .exa-text, .exa-tick";
  /** The axes' own text: its colour is the theme's, never a value's. */
  const FRAME_TEXT = ".exa-tick, .exa-axis";
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const boards = () => [...document.querySelectorAll(".visual .frame .stage")].filter((b) => b.querySelector(LABELS));
  const shown = (el) => {
    const s = getComputedStyle(el);
    return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && el.textContent.trim() !== "";
  };
  const labels = () => boards().flatMap((b) => [...b.querySelectorAll(LABELS)].filter(shown));
  const name = (el) => JSON.stringify(el.textContent.trim().slice(0, 30));
  /** Cut off by its board, or by anything around it that hides what overflows (up to the visual). */
  function clipped() {
    const out = [];
    for (const b of boards()) {
      const box = b.getBoundingClientRect();
      for (let a = b.parentElement; a && !a.matches(".visual"); a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const r = a.getBoundingClientRect();
        if (box.right > r.right + 1 || box.left < r.left - 1 || box.bottom > r.bottom + 1) out.push("clipped: the board is " + Math.round(box.width) + "px wide but only " + Math.round(r.width) + "px of it shows");
      }
    }
    for (const el of labels()) {
      const r = el.getBoundingClientRect();
      for (let a = el.parentElement; a && !a.matches(".visual"); a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === "visible" && s.overflowY === "visible" && !boards().includes(a)) continue;
        const c = a.getBoundingClientRect();
        if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) {
          out.push("clipped: " + name(el) + " runs off its drawing");
          break;
        }
      }
    }
    return [...new Set(out)];
  }
  /**
   * Moves a control end to end and back, counting each label's spot changes: as a quick drag
   * (a value a frame, pausing now and then), or a step at a time, resting at each value the way
   * a hand on a stepped slider does (labels settle at every rest, and must not hop when they do).
   */
  async function sweep(control, stepped) {
    const rt = window.exa;
    const d = rt.model.values[control];
    if (!d || typeof d.min !== "number") return null;
    const start = rt.current[control] ?? d.value;
    const n = stepped ? Math.min(24, Math.max(4, d.step ? Math.round((d.max - d.min) / d.step) : 12)) : 47;
    const path = [...Array(n + 1)].map((_, i) => d.min + ((d.max - d.min) * i) / n);
    const spots = new Map();
    const switches = {};
    const moves = {};
    /** The spot each label last left, and when: going straight back is flicking to and fro. */
    const left = new Map();
    const bounced = new Set();
    const BOUNCE_MS = 800;
    let now = start;
    let dir = "up";
    const problems = new Set();
    const look = () => {
      for (const [key, spot] of Object.entries(spotsNow())) {
        if (spots.has(key) && spots.get(key) !== spot) {
          switches[key + " " + dir] = (switches[key + " " + dir] ?? 0) + 1;
          // Going straight back while the value keeps going the same way (at the far end it turns: that's fair).
          const [back, at, way] = left.get(key) ?? [];
          if (back === spot && way === dir && performance.now() - at < BOUNCE_MS) bounced.add(key);
          left.set(key, [spots.get(key), performance.now(), dir]);
          (moves[key] ??= []).push(control + " " + Math.round(now * 100) / 100 + ": " + spots.get(key) + "→" + spot);
        }
        spots.set(key, spot);
      }
      for (const c of clipped()) problems.add(c);
    };
    // Every frame: the axes' numbers and names keep one colour and one place throughout (FRAME_TEXT).
    const colours = new Map();
    const places = new Map();
    const flashes = new Set();
    let watching = true;
    const watchColours = () => {
      if (!watching) return;
      const seen = {};
      for (const [b, el] of boards().flatMap((b) => [...b.querySelectorAll(FRAME_TEXT)].filter(shown).map((el) => [b, el]))) {
        const kind = el.classList.contains("exa-tick") ? "an axis number" : "an axis name";
        // Placed within its board, as the board is now: the board itself resizing (the step text reflowing) starts afresh.
        const box = b.getBoundingClientRect();
        const at = " at " + control + " " + Math.round(now * 100) / 100;
        const c = getComputedStyle(el).color;
        if (!colours.has(kind)) colours.set(kind, c);
        else if (colours.get(kind) !== c) flashes.add(kind + " " + name(el) + " changed colour (" + colours.get(kind) + " → " + c + ")" + at);
        const id = Math.round(box.width) + "x" + Math.round(box.height) + " " + name(el) + " #" + (seen[name(el)] = (seen[name(el)] ?? 0) + 1);
        const el0 = el.getBoundingClientRect();
        const r = { x: el0.x - box.x, y: el0.y - box.y };
        const was = places.get(id);
        if (!was) places.set(id, [r.x, r.y]);
        else if (Math.hypot(r.x - was[0], r.y - was[1]) > 1) flashes.add(kind + " " + name(el) + " moved " + Math.round(Math.hypot(r.x - was[0], r.y - was[1])) + "px" + at);
      }
      // Looked at just after each paint: what the learner saw, whichever callbacks ran in that frame.
      requestAnimationFrame(() => setTimeout(watchColours, 0));
    };
    let k = 0;
    // To the start of the range first: a jump, as when the AI sets a value; moves for it aren't counted.
    rt.setValue(control, path[0], false);
    await wait(stepped ? 400 : 100);
    for (const key of Object.keys(spotsNow())) spots.delete(key);
    look();
    watchColours();
    for (const [i, v] of [...path, ...[...path].reverse()].entries()) {
      rt.setValue(control, v, false);
      now = v;
      dir = i < path.length ? "up" : "down";
      await frame();
      await frame();
      look();
      if (stepped || ++k % 16 === 0) {
        await wait(450);
        look();
      }
    }
    // Back to where it was: a jump, as when the AI sets a value; labels may move for it, uncounted.
    rt.setValue(control, start, true);
    await wait(900);
    watching = false;
    return { switches, moves, bounced: [...bounced], clipped: [...problems], flashes: [...flashes].slice(0, 4) };
  }
  /** Each placed label's spot, known by its text and which of that text it is (an axis and a guide may both say "Price"). */
  function spotsNow() {
    const seen = {};
    const out = {};
    for (const el of boards().flatMap((b) => [...b.querySelectorAll("[data-spot]")])) {
      const text = el.textContent.trim().slice(0, 30) || "?";
      seen[text] = (seen[text] ?? 0) + 1;
      if (el.dataset.spot !== "hidden") out[seen[text] > 1 ? text + " #" + seen[text] : text] = el.dataset.spot;
    }
    return out;
  }
  const shows = (text) => labels().some((el) => el.textContent.trim() === text);
  window.__ll = { boards: () => boards().length, clipped, sweep, shows, spots: spotsNow };
})()`;

let found = 0;
for (const file of lessons) {
  const name = basename(file, ".json");
  const issues = await check(file, name);
  found += issues.length;
  console.log(issues.length ? `✗ ${name}\n  ${[...new Set(issues)].join("\n  ")}` : `✓ ${name}`);
}
console.log(`\nScreenshots: ${out}/`);
process.exit(found ? 1 : 0);
