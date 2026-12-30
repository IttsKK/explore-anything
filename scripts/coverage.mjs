// Coverage run: fresh agents answer a fixed bank of questions from many domains through
// the real MCP server, a few at a time, so we see how well Explore Anything answers what people ask,
// not only what its kits were built for. Each agent is clean (like a learner's install,
// see server/scripts/agent.mjs) with its own hub, headless window and Explore Anything home.
//
//   node scripts/coverage.mjs                      every question in docs/kits/coverage.json
//   node scripts/coverage.mjs btree dominant7      just these ids
// Options (env): PAR=4 agents at once, MODEL=sonnet, TAG=cover (lesson and log names), BANK=<questions.json>,
// AGENT=codex, cursor or antigravity to ask that one instead of Claude Code
//
// Each lesson is saved to kits/<the kit it used most>/review/lessons/<TAG>-<id>.json, so it
// shows in the studio as fresh-<kit>-<TAG>-<id>, with a contact sheet of every step in
// .coverage/<TAG>-<id>.png and the agent's log beside it. Needs the dev server and
// ImageMagick for the sheets. Runs real agents: use it after changes that should move
// coverage, not on every edit.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { teachingReview } from "./lib/teaching-review.mjs";
import { qualityFingerprint } from "./lib/quality-inputs.mjs";
import { needServer, openPage, sleep } from "./lib/browser.mjs";

const ROOT = new URL("../", import.meta.url).pathname;
const OUT = join(ROOT, ".coverage");
const PORT = 1420;
const TAG = process.env.TAG ?? "cover";
const PAR = Number(process.env.PAR ?? 4);
if (!Number.isInteger(PAR) || PAR < 1) throw new Error("PAR must be a positive integer.");
if (!/^[a-z0-9][a-z0-9-]*$/.test(TAG)) throw new Error("TAG must contain lowercase letters, digits or hyphens.");
const PORT_TIMEOUT = 60_000;
const provider = ["codex", "cursor", "antigravity"].includes(process.env.AGENT) ? process.env.AGENT : "claude";
const scratch = process.env.FROM_SCRATCH === "1";
// BANK=<file> asks the questions in another file of the same shape: a one-off question without editing the banks.
const bank = JSON.parse(readFileSync(process.env.BANK ? resolve(process.env.BANK) : join(ROOT, scratch ? "docs/kits/demos.json" : "docs/kits/coverage.json"), "utf8")).questions;
const only = process.argv.slice(2);
const todo = only.length ? bank.filter((q) => only.includes(q.id)) : bank;
const unknown = only.filter((id) => !bank.some((q) => q.id === id));
if (unknown.length || !todo.length) throw new Error(`Unknown question IDs: ${unknown.join(", ")}`);
const budget = Number(process.env.MAX_RUNS ?? bank.length);
if (!Number.isInteger(budget) || budget < todo.length) throw new Error(`Requested ${todo.length} generations exceeds MAX_RUNS=${budget}.`);

function lines(child, on) {
  let rest = "";
  const take = (chunk) => {
    rest += String(chunk);
    const all = rest.split("\n");
    rest = all.pop() ?? "";
    all.forEach(on);
  };
  child.stdout?.on("data", take);
  child.stderr?.on("data", take);
}

/** One question: a hub and window of its own, the agent, then the lesson saved and its sheet. */
async function ask(q) {
  const home = join(OUT, "homes", `${TAG}-${q.id}`);
  rmSync(home, { recursive: true, force: true });
  mkdirSync(home, { recursive: true });
  const log = [];
  // What the agent was shown of each step, in order.
  const pictures = join(OUT, "pictures", `${TAG}-${q.id}`);
  rmSync(pictures, { recursive: true, force: true });
  mkdirSync(pictures, { recursive: true });
  const env = { ...process.env, EXPLORE_HOME: home, EXPLORE_KEEP_PICTURES: pictures, EXPLORE_SHARED_ONLY: scratch ? "components" : q.role === "generalisation" ? "1" : "0", ...(process.env.MODEL ? { AGENT_MODEL: process.env.MODEL } : {}) };
  const hub = spawn(process.execPath, [join(ROOT, "server/scripts/hub.mjs")], { env });
  let page;
  let agent;
  let disposed = false;
  const t0 = Date.now();
  let status;
  let error;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("Timed out waiting for the lesson window")), PORT_TIMEOUT);
      function finish(error) {
        clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      }
      hub.once("error", finish);
      hub.once("exit", () => finish(new Error("Lesson hub exited")));
      lines(hub, async (line) => {
        // The hub's connect URL includes a session token. Do not write it to the log.
        const open = line.match(/^open: (http\S+)/);
        if (!open) log.push(`hub: ${line}`);
        if (open && !disposed) {
          try {
            const opened = await openPage(`http://localhost:${PORT}/${new URL(open[1]).search}&embed`, { width: 880, height: 620, scale: 1 });
            if (disposed) await opened.close();
            else page = opened;
          } catch (err) {
            finish(err);
          }
        }
        if (line === "page connected") finish();
      });
    });
    agent = spawn(process.execPath, [join(ROOT, "server/scripts/agent.mjs"), q.question], { env });
    lines(agent, (line) => log.push(line));
    status = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        agent.kill();
        reject(new Error("Generation timed out after 10 minutes"));
      }, 600_000);
      agent.once("error", (err) => { clearTimeout(timer); reject(err); });
      agent.once("close", (code) => { clearTimeout(timer); resolve(code); });
    });
    if (status !== 0) error = `Agent exited with status ${status ?? "unknown"}`;
    await sleep(2500); // allow the last workspace change to save
  } catch (err) {
    error = err.message;
  } finally {
    disposed = true;
    await page?.close().catch(() => {});
    hub.kill("SIGTERM");
  }
  writeFileSync(join(OUT, `${TAG}-${q.id}.log`), log.join("\n"));
  const model = log.find((line) => line.startsWith("model "))?.slice(6) ?? "unknown";
  const tokenLine = log.join("\n").match(/tokens out (\d+), in (\d+), cached (\d+)/);
  const usage = tokenLine ? { output: Number(tokenLine[1]), freshInput: Number(tokenLine[2]), cachedInput: Number(tokenLine[3]) } : null;
  const responseBytes = log.filter((line) => /^tool response bytes \d+$/.test(line)).map((line) => Number(line.split(" ").at(-1)));
  const saved = save(q, home, model);
  const elapsedSeconds = Math.round((Date.now() - t0) / 1000);
  const complete = Boolean(saved && saved.steps === saved.planned && !error);
  console.log(`${complete ? "✓" : "✗"} ${q.id}: ${saved ? `${saved.steps}/${saved.planned} steps${saved.chapters > 1 ? ` in ${saved.chapters} chapters` : ""} in ${saved.name}` : "no lesson"} (${elapsedSeconds}s)`);
  return { id: q.id, model, usage, elapsedSeconds, responseBytes, saved, complete, error };
}

/** The newest workspace in the agent's home, as a lesson file the studio replays (as app/fresh.ts saves them). */
function save(q, home, model) {
  const dir = join(home, "workspaces");
  if (!existsSync(dir)) return undefined;
  const newest = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => join(dir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  if (!newest) return undefined;
  const ws = JSON.parse(readFileSync(newest, "utf8")).workspace;
  const written = ws.plan.filter((p) => p.id in ws.steps);
  if (!written.length) return undefined;
  if (written.length !== ws.plan.length) return { steps: written.length, planned: ws.plan.length };
  const kinds = {};
  JSON.stringify(ws.steps).replace(/"kind":"([a-z]+)\./g, (_, k) => ((kinds[k] = (kinds[k] ?? 0) + 1), ""));
  const kit = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "sketch";
  const lesson = {
    title: ws.title,
    ...(ws.figures ? { figures: true } : {}),
    plan: ws.plan.map((p) => p.title),
    steps: written.map((p) => {
      const { id: _id, revision: _revision, title, ...rest } = ws.steps[p.id];
      const kept = Object.entries(rest).filter(([k, v]) => !(Array.isArray(v) && !v.length) || k === "controls" || k === "readouts"); // [] there is a choice: none
      return { ...(title && title !== p.title ? { title } : {}), ...Object.fromEntries(kept) };
    }),
    fresh: { fromScratch: scratch, question: q.question, model, requestedModel: process.env.MODEL ?? null, provider, at: new Date().toISOString(), coverage: q.domain },
  };
  const out = join(ROOT, "kits", kit, "review", "lessons");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${TAG}-${q.id}.json`), `${JSON.stringify(lesson, null, 2)}\n`);
  const review = teachingReview(lesson.steps);
  for (const prompt of review.prompts) console.log("Review", q.id, prompt);
  return { review, form: ws.figures ? "explainer" : "lesson", name: `fresh-${kit}-${TAG}-${q.id}`, steps: written.length, planned: ws.plan.length, chapters: ws.chapters?.length ?? 1, kits: Object.keys(kinds).join(" + ") };
}

/** Every step of a saved lesson once it has settled, side by side. */
async function sheet(name, file, expectedSteps, retry = true) {
  let page;
  try {
    page = await openPage(`http://localhost:${PORT}/?view=demo&lesson=${name}&auto=1&pace=0&embed`, { width: 880, height: 620, scale: 1 });
    // Each step is checked before it's drawn, and a heavy one takes a while.
    const count = () => page.evaluate("exa.workspace?.plan.filter((step) => step.id in exa.workspace.steps).length ?? 0");
    let n = 0;
    for (const until = Date.now() + 40_000; Date.now() < until && (n = await count()) < expectedSteps; ) await sleep(300);
    await sleep(1500);
    if (n !== expectedSteps) throw new Error(`Expected ${expectedSteps} rendered steps, got ${n}`);
    const shots = [];
    for (let i = 0; i < n; i++) {
      await page.evaluate(`exa.handle({ op: "go_to_step", workspace: exa.workspace.id, step: exa.workspace.plan[${i}].id })`);
      await sleep(2500);
      if (!await page.evaluate(`typeof exa !== "undefined" && exa.workspace.at === exa.workspace.plan[${i}].id && !!document.querySelector(".workspace")`))
        throw new Error("Lost the expected lesson during capture");
      const shot = join(OUT, `${file}-${i + 1}.png`);
      writeFileSync(shot, await page.screenshot());
      shots.push(shot);
    }
    // Without ImageMagick the step pictures stay as they are.
    try { execFileSync("montage", [...shots, "-tile", "2x", "-geometry", "+3+3", "-resize", "50%", join(OUT, `${file}.png`)]); } catch (e) { if (e.code === "ENOENT") return true; throw e; }
    for (const s of shots) rmSync(s);
    return true;
  } catch (e) {
    if (retry) {
      await page?.close();
      page = undefined;
      await sleep(1500);
      return sheet(name, file, expectedSteps, false);
    }
    console.log(`  (no sheet for ${name}: ${e.message})`);
    return false;
  } finally {
    await page?.close();
  }
}

await needServer(PORT);
mkdirSync(OUT, { recursive: true });
const queue = [...todo];
const results = [];
const fingerprint = qualityFingerprint(ROOT);
execFileSync("pnpm", ["--filter", "@explore/server", "build"], { cwd: ROOT, stdio: "inherit" });
await Promise.all(
  Array.from({ length: Math.min(PAR, todo.length) }, async () => {
    for (let q = queue.shift(); q; q = queue.shift()) {
      try {
        results.push(await ask(q));
      } catch (err) {
        results.push({ id: q.id, complete: false, error: err.message });
      }
    }
  }),
);
// New lesson files reach the dev server's lesson list when the module that globs them is touched.
const lister = join(ROOT, "app/src/dev/script.ts");
utimesSync(lister, new Date(), new Date());
await sleep(2000);
for (const result of results) {
  const question = bank.find(q => q.id === result.id);
  if (scratch || question?.role) {
    const { role, outcome, reject, acceptable } = question;
    result.criteria = { role, outcome, reject, acceptable, sharedOnly: scratch || role === "generalisation" };
  }
  if (scratch && result.saved?.name) {
    const kit = result.saved.name.split("-")[1];
    const path = join(ROOT, "kits", kit, "review", "lessons", `${TAG}-${result.id}.json`);
    const check = spawnSync(process.execPath, [join(ROOT, "scripts/demo-check.mjs"), path], { encoding: "utf8", timeout: 60000 });
    result.interactionCheck = { passed: check.status === 0, output: [check.stdout, check.stderr, check.error?.message].filter(Boolean).join("\n") };
    console.log(result.interactionCheck.output);
  }
  result.sheet = result.saved?.name ? await sheet(result.saved.name, `${TAG}-${result.id}`, result.saved.steps) : false;
}
const completed = results.filter((result) => result.complete && result.sheet).length;
const stale = fingerprint !== qualityFingerprint(ROOT);
writeFileSync(join(OUT, `${TAG}-report.json`), JSON.stringify({
  fingerprint, stale, fromScratch: scratch, provider, requestedModel: process.env.MODEL ?? null,
  expected: todo.length, attempted: results.length, completed,
  results: results.sort((a, b) => a.id.localeCompare(b.id)),
}, null, 2));
console.log(`\n${completed} of ${todo.length} complete with contact sheets. Report: .coverage/${TAG}-report.json`);
const flagged = results.filter(result => result.interactionCheck?.passed === false);
if (flagged.length) console.error("Review interaction checks:", flagged.map(r => r.id).join(", "));
if (stale) console.error("Sources changed during generation. Do not use this run for comparisons.");
process.exitCode = completed === todo.length && !stale && !flagged.length ? 0 : 1;
