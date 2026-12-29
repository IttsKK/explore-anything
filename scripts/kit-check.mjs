// Every gate a kit must pass, in one command:
//
//   node scripts/kit-check.mjs <kit id> [--port 1420] [--fast]
//
//   1. types:     svelte-check on the kit
//   2. contract:  test/kits (manifest, schema, examples, hygiene) and the kit's own tests
//   3. gallery:   every component's example, opened in the real renderer at two window
//                 sizes in light and dark: errors, jumps on first draw, overlapping,
//                 off-frame or tiny text, components that draw nothing. Screenshots
//                 tiled into one contact sheet per component.
//   3b. tap sizes: on the same pages, every handle and control the kit draws takes presses over
//                 24×24 px at 880 wide and 44×44 at 420 (scripts/taps.mjs; kit-core minHit, .exa-hit).
//   3c. concept page: kits/<id>/idea/index.html, if there is one, fits 420 and 1200 px wide
//                 without scrolling sideways or cutting anything off (scripts/concept-width.mjs).
//   4. play-test: the kit's example lessons, played like a learner (scripts/playtest.mjs),
//                 at both sizes, then in dark (skipped with --fast).
//   5. browser tests: the kit's own, kits/<id>/test/browser/*.mjs (real pointer, over time).
//
// Needs the dev server on the port (`pnpm dev:web`, or `pnpm --filter @explore/app exec vite
// --port <port> --strictPort`), a Chromium browser and ImageMagick. Writes everything to
// .kitcheck/<id>/ and exits 1 if any gate fails.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";
import { dragHandles } from "./lib/drags.mjs";
import { deadFields } from "./lib/fields.mjs";
import { smallTaps, TAP_SIZES } from "./taps.mjs";
import { checkWidth } from "./concept-width.mjs";
import { exampleFiles, qualityFingerprint } from "./lib/quality-inputs.mjs";
import { loadEngine, ROOT } from "./lib/engine.mjs";

const args = process.argv.slice(2);
const id = args[0];
if (!id || id.startsWith("--")) throw new Error("Usage: node scripts/kit-check.mjs <kit id> [--port 1420] [--fast]");
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const port = flag("--port", "1420");
const fast = args.includes("--fast");
if (!/^[a-z][a-z0-9-]*$/.test(id) || !existsSync(join(ROOT, "kits", id, "src", "manifest.ts"))) throw new Error(`Unknown built kit "${id}"`);
const fingerprint = qualityFingerprint(ROOT);
const out = join(ROOT, ".kitcheck", id);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const results = [];
const gate = (name, problems, counts) => {
  results.push({ name, problems, ...(counts ? { counts } : {}) });
  console.log(problems.length ? `✗ ${name}\n  ${problems.join("\n  ")}` : `✓ ${name}`);
};
const run = (cmd, argv) => {
  const r = spawnSync(cmd, argv, { cwd: ROOT, encoding: "utf8" });
  return { ok: r.status === 0, text: `${r.stdout ?? ""}${r.stderr ?? ""}${r.error?.message ?? ""}}` };
};
const tail = (text, n = 40) => text.trim().split("\n").slice(-n);

// 1. Types.
const types = run("pnpm", ["--filter", `@explore/kit-${id}`, "check"]);
gate("types", types.ok ? [] : tail(types.text, 30));

// 2. Contract and unit tests.
const tests = [`test/kits`, ...(existsSync(join(ROOT, "kits", id, "test")) ? [`kits/${id}/test`] : [])];
const unit = run("pnpm", ["vitest", "run", ...tests, "-t", `kit ${id}|^(?!kit )`]);
gate("contract and unit tests", unit.ok ? [] : ["Unit test command failed", ...tail(unit.text.replace(/\x1b\[[0-9;]*m/g, "").split("\n").filter((l) => /FAIL|×|Error|expected|^\s+[+-] /.test(l)).join("\n"), 60)]);

// 3. Gallery.
await needServer(port);
const { kits } = await loadEngine();
const manifest = kits.find((k) => k.id === id);
if (!manifest) throw new Error(`No kit "${id}" under kits/.`);
const probe = readFileSync(join(ROOT, "scripts/playtest/probe.js"), "utf8");
const SIZES = [[880, 620], [420, 720]];
const gallery = [];
const taps = [];
for (const c of manifest.components) {
  const kind = `${id}.${c.type}`;
  const shots = [];
  for (const [w, h] of SIZES) {
    for (const theme of ["light", "dark"]) {
      const where = `${kind} ${w}x${h} ${theme}`;
      let page;
      try {
        page = await openPage(`http://localhost:${port}/?view=gallery&kind=${kind}&theme=${theme}`, { width: w, height: h, dark: theme === "dark", scale: 1 });
        await page.evaluate(probe);
        const drawing = await page.evaluate("window.__lp.watch(2600)");
        await sleep(200);
        const rest = await page.evaluate("window.__lp.atRest()");
        const failed = await page.evaluate("document.querySelector('.error')?.textContent ?? ''");
        const file = join(out, `${c.type}-${w}x${h}-${theme}.png`);
        writeFileSync(file, await page.screenshot());
        shots.push(file);
        // Drag every handle for real, once per size (light), after the screenshot.
        const tapSize = TAP_SIZES.find(([tw]) => tw === w);
        if (theme === "light" && tapSize) taps.push(...(await smallTaps(page, tapSize, ".stage .visual")).map((p) => `${kind} ${p}`));
        if (theme === "light") gallery.push(...(await dragHandles(page)).map((p) => `${where}: ${p}`));
        gallery.push(...[...drawing, ...rest, ...page.errors().map((e) => `error: ${e}`), ...(await page.evaluate("window.__lp.errors()")).map((e) => `error: ${e}`), ...(failed ? [`didn't open: ${/items: Too small/.test(failed) ? `the app on port ${port} doesn't know this kit yet; restart that dev server (new kits are found at startup)` : failed}`] : [])].map((p) => `${where}: ${p}`));
        // Change each field between steps, on a fresh page: once per component.
        if (theme === "light" && w === SIZES[0][0]) {
          await page.close();
          page = await openPage(`http://localhost:${port}/?view=gallery&kind=${kind}&theme=${theme}`, { width: w, height: h, dark: false, scale: 1 });
          gallery.push(...(await deadFields(page, id, kind, c)).map((p) => `${kind}: ${p}`));
        }
      } catch (e) {
        gallery.push(`${where}: couldn't check (${e.message}); is the dev server running on port ${port}?`);
      } finally {
        await page?.close();
      }
    }
  }
  tile(shots, join(out, `gallery-${c.type}.png`));
}
gate("gallery", [...new Set(gallery)]);
gate("tap sizes", [...new Set(taps)]);
if (existsSync(join(ROOT, "kits", id, "idea", "index.html"))) gate("concept page width", await checkWidth(id, port));

// 4. Play-test the example lessons.
const examples = exampleFiles(ROOT, id);
if (!examples.length) gate("play-test", ["No example lessons found"]);
else if (fast) {
  gate("play-test", ["Skipped with --fast"], { expected: examples.length * 4, attempted: 0, passed: 0, failed: 0, skipped: examples.length * 4 });
} else {
  for (const theme of ["light", "dark"]) {
    const dir = join(out, `play-${theme}`);
    const play = run("node", ["scripts/playtest.mjs", "--kit", id, "--port", port, "--out", dir, "--narrow", ...(theme === "dark" ? ["--dark"] : [])]);
    const report = join(dir, "results.json");
    const counts = existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : null;
    const complete = counts?.attempted === examples.length * 2 && counts.skipped === 0;
    gate(`play-test ${theme}`, play.ok && complete && counts.failed === 0 ? [] : [
      ...(!play.ok ? ["Playtest exited unsuccessfully"] : []),
      ...(!complete ? ["Playtest did not complete the expected runs"] : []),
      ...tail(play.text, 60).filter((line) => line.trim() && !line.startsWith("✓") && !line.startsWith("Filmstrips")),
    ], counts);
  }
}
// 5. The kit's own browser tests: kits/<id>/test/browser/*.mjs, each run with --port, exit 0 to pass.
//    For behaviour only a real pointer over time shows (a column readjusting after release).
const browserDir = join(ROOT, "kits", id, "test", "browser");
if (existsSync(browserDir)) {
  for (const file of readdirSync(browserDir).filter((f) => f.endsWith(".mjs")).sort()) {
    const r = run("node", [join(browserDir, file), "--port", port]);
    gate(`browser test ${file}`, r.ok ? [] : tail(r.text, 40).filter((line) => line.trim() && !line.trim().startsWith("✓")));
  }
}
if (fingerprint !== qualityFingerprint(ROOT)) gate("source snapshot", ["Inputs changed during the run. Rerun the checks."]);
const failed = results.filter((r) => r.problems.length && !r.counts?.skipped);
writeFileSync(join(out, "report.json"), JSON.stringify({ fingerprint, gates: results }, null, 2));
console.log(`
${failed.length ? `${failed.length} gate(s) failed` : fast ? "Partial run. Lesson playtests skipped." : "All gates passed"}. Screenshots and filmstrips: .kitcheck/${id}/`);
process.exit(failed.length ? 1 : 0);

/** Tiles screenshots into one labelled sheet, then removes them. */
function tile(files, to) {
  if (!files.length) return;
  try {
    execFileSync("montage", [...files.flatMap((f) => ["-label", f.split("/").pop().replace(".png", ""), f]), "-tile", "2x", "-geometry", "620x620+6+6", "-pointsize", "13", to]);
    for (const f of files) rmSync(f);
  } catch {
    // Without ImageMagick the shots stay as they are.
  }
}
