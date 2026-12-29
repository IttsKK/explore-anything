// Drags every handle on the visual with a real mouse, as a learner would, and reports what a
// person would notice (docs/kits/style.md, "Interaction"):
// - a handle the learner can't reach: covered by something else, even scrolled into view
// - the handle doesn't stay with the pointer: it slides back while the pointer moves on
//   (jitter), lags far behind, or vanishes mid-drag
// - flicker or jumps anywhere on the visual while dragging (the probe's watch)
// - a handle that changes nothing
// - with several components on screen: a drag that changes one of them and nothing else,
//   no lesson value and no other view (two views of one scene that don't stay in step)
// Needs the probe (scripts/playtest/probe.js) loaded in the page.
import { sleep } from "./browser.mjs";

/** Where the visual is on the page, for screenshots of just it. */
const VISUAL = "(() => { const r = document.querySelector('.stage .visual')?.getBoundingClientRect(); return r && { x: r.x, y: r.y, width: r.width, height: r.height }; })()";
const FRAMES = "[...document.querySelectorAll('.stage .frame')].map((f) => { const r = f.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })";
const VALUES = "JSON.stringify(window.exa?.current ?? {})";
const STEPS = 24;
/** The pointer's path: right and a little up, 2.5px a frame. */
const DX = 2.5;
const DY = -1.2;

export async function dragHandles(page) {
  const issues = [];
  const count = (await page.evaluate("window.__lp.handles()")).length;
  for (let i = 0; i < count; i++) {
    // Handles move as others are dragged: find this one again, and bring it into view.
    const listed = (await page.evaluate("window.__lp.handles()"))[i];
    const spot = listed && (await page.evaluate(`window.__lp.reach(${i})`));
    const clip = await page.evaluate(VISUAL);
    if (!listed || !spot || !clip) break;
    const h = { ...listed, x: spot.x, y: spot.y };
    const name = `dragging ${h.name}`;
    if (spot.covered) {
      issues.push(`${h.name} can't be reached: ${spot.covered} covers it`);
      continue;
    }
    const before = await page.screenshot(clip);
    const frames = await page.evaluate(FRAMES);
    const views = await Promise.all(frames.map((f) => page.screenshot(f)));
    const values = await page.evaluate(VALUES);
    await page.evaluate("window.__lp.start(null, 2400)");
    await page.mouse("mouseMoved", h.x, h.y);
    await page.mouse("mousePressed", h.x, h.y);
    const path = [h];
    for (let k = 1; k <= STEPS; k++) {
      await page.mouse("mouseMoved", h.x + DX * k, h.y + DY * k);
      path.push(await page.evaluate(`window.__lp.handleAt(${i})`));
      await sleep(10);
    }
    await page.mouse("mouseReleased", h.x + DX * STEPS, h.y + DY * STEPS);
    issues.push(...follows(path).map((p) => `${name}: ${p}`));
    for (const issue of await page.evaluate("window.__lp.finish()")) issues.push(`${name}: ${issue}`);
    await sleep(300);
    if (before.equals(await page.screenshot(clip))) issues.push(`${name} changed nothing on the visual`);
    else if (frames.length > 1 && values === (await page.evaluate(VALUES))) {
      const changed = [];
      for (const [k, f] of frames.entries()) if (!views[k].equals(await page.screenshot(f))) changed.push(k);
      if (changed.length === 1) issues.push(`${name} changed only its own component: no lesson value and no other view followed (two views of one scene must share values)`);
    }
  }
  return issues;
}

/** Does the handle stay with the pointer? `path` is where it was after each pointer move. */
function follows(path) {
  const issues = [];
  if (path.some((p) => !p)) return ["the handle vanished mid-drag (redrawn instead of moved?)"];
  const start = path[0];
  const end = path.at(-1);
  const moved = Math.hypot(end.x - start.x, end.y - start.y);
  if (moved < 1) return issues; // Pinned: a handle at its limit, or one that only moves another way.
  // Along the way the handle itself went, it should never go back while the pointer moves on.
  const ux = (end.x - start.x) / moved;
  const uy = (end.y - start.y) / moved;
  const along = path.map((p) => (p.x - start.x) * ux + (p.y - start.y) * uy);
  let back = 0;
  for (let k = 1; k < along.length; k++) if (along[k] < along[k - 1] - 1.5) back++;
  if (back >= 2) issues.push(`the handle jitters: it slid back ${back} times while the pointer moved steadily on`);
  // The pointer's travel along that same direction; a handle still moving at the end isn't at a stop.
  const pointer = STEPS * (DX * ux + DY * uy);
  const stillMoving = Math.abs(along.at(-1) - along.at(-5)) > 2;
  if (stillMoving && pointer > 10 && moved < 0.5 * pointer) issues.push(`the handle lags: it moved ${moved.toFixed(0)}px while the pointer moved ${pointer.toFixed(0)}px its way`);
  return issues;
}
