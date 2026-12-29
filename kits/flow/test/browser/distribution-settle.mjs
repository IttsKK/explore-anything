// flow.distribution in the real renderer, driven by a real pointer: every control that moves the
// split (the lesson's sliders, the divider on the pool bar, the columns themselves) is dragged
// and released while the columns are sampled every frame, through the release and one second
// after it. Fails if:
//   - a column keeps moving after the learner lets go (it must land with the hand: the
//     regression where the columns' scale glided after the split and the bars readjusted on
//     release),
//   - a drag that should move the columns doesn't,
//   - a pulled column doesn't stay with the pointer,
//   - a handle's keys don't move it, or a column moves on after a key press.
//
//   node kits/flow/test/browser/distribution-settle.mjs [--port 1420] [lesson.json ...]
//
// Lessons default to the festival lessons the jank was reported on and two-friends.json (the
// "$20 between two friends" question, written with the ordinary component). Each is played at
// 880×620 and 420×720. Needs the dev server (`pnpm dev:web`) and a Chromium browser.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { needServer, openPage, sleep } from "../../../../scripts/lib/browser.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "../../../..");
const args = process.argv.slice(2);
const port = args.includes("--port") ? args[args.indexOf("--port") + 1] : "1420";
const given = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--port");
const lessons = given.length
  ? given
  : [join(here, "two-friends.json")];
const SIZES = [[880, 620], [420, 720]];
/** A column that moves more than this after the release is a readjustment the learner sees. */
const DRIFT_PX = 0.5;
const SETTLE_MS = 1000;
const STEPS = 28;

await needServer(port);
let failed = 0;
const fail = (where, what) => {
  failed++;
  console.log(`  ✗ ${where}: ${what}`);
};

// In the page: the top of every column's fill, every frame, with marks for press and release.
const RECORD = `(() => {
  window.__dist = { rec: [], mark: "" };
  const t0 = performance.now();
  const tops = () => [...document.querySelectorAll(".distribution g.col rect.fresh")].map((r) => +r.getAttribute("y"));
  const tick = () => { window.__dist.rec.push({ t: performance.now() - t0, tops: tops(), mark: window.__dist.mark }); window.__dist.raf = requestAnimationFrame(tick); };
  tick();
})()`;
const STOP = "(() => { cancelAnimationFrame(window.__dist.raf); return window.__dist.rec; })()";
const HANDLES = `[...document.querySelectorAll(".stage [role=slider]")].filter((e) => e.getBoundingClientRect().width > 0).map((e, i) => {
  e.dataset.settleTest = i;
  const inSvg = !!e.closest("svg");
  const grip = e.querySelector("[data-grip]") ?? e.querySelector(".thumb") ?? e.querySelector(".knob") ?? e;
  const r = grip.getBoundingClientRect();
  return { i, name: e.getAttribute("aria-label"), inSvg, vertical: e.getAttribute("aria-orientation") === "vertical", x: r.x + r.width / 2, y: r.y + r.height / 2 };
})`;
const SHOW = (i) => `(() => { const e = document.querySelector('[data-settle-test="${i}"]'); e.scrollIntoView({ block: "center" }); const g = e.querySelector("[data-grip]") ?? e.querySelector(".thumb") ?? e.querySelector(".knob") ?? e; const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, now: e.getAttribute("aria-valuenow") }; })()`;

function judge(where, rec, { expectMove }) {
  const r = rec.findIndex((f) => f.mark === "released");
  const p = rec.findIndex((f) => f.mark === "pressed");
  if (r < 1 || p < 0) return fail(where, "no frames recorded around the release");
  const ref = rec[r - 1].tops;
  // From the last frame before the press: a key's change can show in the first frame after it.
  const start = rec[Math.max(0, p - 1)].tops;
  const moved = Math.max(0, ...rec.slice(p, r).flatMap((f) => f.tops.map((v, i) => Math.abs(v - start[i]))));
  let drift = 0;
  let lastAt = 0;
  for (const f of rec.slice(r)) {
    const d = Math.max(0, ...f.tops.map((v, i) => Math.abs(v - ref[i])));
    if (d > drift) drift = d;
    if (d > DRIFT_PX) lastAt = f.t - rec[r].t;
  }
  const line = `columns moved ${moved.toFixed(1)}px during the drag, ${drift.toFixed(2)}px after release`;
  if (drift > DRIFT_PX) fail(where, `${line}: they readjusted on their own for ${Math.round(lastAt)}ms after the learner let go`);
  else if (expectMove && moved < 1) fail(where, `${line}: it didn't move the columns`);
  else console.log(`  ✓ ${where}: ${line}`);
}

for (const file of lessons) {
  const lesson = JSON.parse(readFileSync(file, "utf8"));
  for (const [w, h] of SIZES) {
    const page = await openPage(`http://localhost:${port}/?view=demo&panel=0&theme=light`, { width: w, height: h, scale: 1 });
    try {
      const wrote = await page.evaluate(`(async () => {
        const rt = window.exa;
        const o = await rt.handle({ op: "open_workspace", title: ${JSON.stringify(lesson.title)}, plan: ${JSON.stringify(lesson.plan)}, session: "settle" });
        if (!o.ok) return o.error.message;
        for (const [i, c] of ${JSON.stringify(lesson.steps)}.entries()) {
          const r = await rt.handle({ op: "write_step", workspace: rt.workspace.id, step: rt.workspace.plan[i].id, content: c });
          if (!r.ok) return r.error.message;
        }
        return "";
      })()`);
      if (wrote) {
        fail(`${lesson.title} ${w}×${h}`, `couldn't write the lesson: ${wrote}`);
        continue;
      }
      const plan = await page.evaluate("window.exa.workspace.plan.map((p) => p.id)");
      for (const [n, step] of plan.entries()) {
        await page.evaluate(`window.exa.handle({ op: "go_to_step", workspace: window.exa.workspace.id, step: ${JSON.stringify(step)} })`);
        await sleep(1800);
        if (!(await page.evaluate("!!document.querySelector('.distribution g.col')"))) continue;
        // A played playhead goes to its end, as after pressing play: the columns are full.
        await page.evaluate(`(() => { const r = window.exa; for (const [k, d] of Object.entries(r.model.values)) if (d.play) r.setValue(k, d.max, true); })()`);
        await sleep(900);
        const handles = await page.evaluate(HANDLES);
        for (const hd of handles) {
          const where = `${lesson.title} ${w}×${h} step ${n + 1}, ${hd.name}`;
          const at = await page.evaluate(SHOW(hd.i));
          // Drag towards the middle of its range, so it never starts pinned at an end.
          const dir = Number(at.now) > 50 ? -1 : 1;
          const [dx, dy] = hd.vertical ? [0, -3 * dir] : [4 * dir, 0];
          const before = await page.evaluate("document.querySelector('.distribution g.col rect.fresh') ? 1 : 0");
          if (!before) continue;
          await page.evaluate(RECORD);
          await page.mouse("mouseMoved", at.x, at.y);
          await page.evaluate("window.__dist.mark = 'pressed'");
          await page.mouse("mousePressed", at.x, at.y);
          for (let k = 1; k <= STEPS; k++) {
            await page.mouse("mouseMoved", at.x + dx * k, at.y + dy * k);
            await sleep(16);
          }
          // The hand rests a moment before letting go: what's on screen now is what it chose.
          await sleep(120);
          const grip = hd.vertical ? await page.evaluate(SHOW(hd.i)) : undefined;
          await page.evaluate("window.__dist.mark = 'released'");
          await page.mouse("mouseReleased", at.x + dx * STEPS, at.y + dy * STEPS);
          await sleep(SETTLE_MS);
          judge(where, await page.evaluate(STOP), { expectMove: hd.inSvg });
          // A pulled column stays with the pointer (unless it hit the top or bottom).
          if (grip && Math.abs(grip.y - (at.y + dy * STEPS)) > 2 && Math.abs(grip.y - at.y) > 2) fail(where, `the column's grip ended ${Math.abs(grip.y - (at.y + dy * STEPS)).toFixed(1)}px from the pointer`);
          // And from the keyboard.
          if (hd.inSvg) {
            const was = (await page.evaluate(SHOW(hd.i))).now;
            await page.evaluate(`document.querySelector('[data-settle-test="${hd.i}"]').focus()`);
            await page.evaluate(RECORD);
            await page.evaluate("window.__dist.mark = 'pressed'");
            await page.evaluate(`document.querySelector('[data-settle-test="${hd.i}"]').dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(dir > 0 ? "ArrowUp" : "ArrowDown")}, bubbles: true }))`);
            // A key step may glide like any value change (about 520ms); after that, nothing moves.
            await sleep(700);
            await page.evaluate("window.__dist.mark = 'released'");
            await sleep(SETTLE_MS);
            const rec = await page.evaluate(STOP);
            const now = (await page.evaluate(SHOW(hd.i))).now;
            if (now === was) fail(`${where} (keys)`, `the arrow key didn't move it (${was}%)`);
            else judge(`${where} (keys, ${was}% → ${now}%)`, rec, { expectMove: true });
          }
        }
      }
      for (const e of page.errors()) fail(`${lesson.title} ${w}×${h}`, `page error: ${e}`);
    } finally {
      await page.close();
    }
  }
}
console.log(failed ? `\n✗ ${failed} problem${failed === 1 ? "" : "s"}` : "\n✓ every column lands with the hand");
process.exit(failed ? 1 : 0);
