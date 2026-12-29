// The resize gate (see playtest.mjs): the window at sizes from narrow to full screen, and dragged
// from one to the other a step at a time, measuring the layout (layout.js) at every stop: mid-drag
// for what must hold at every moment, and once still for the rest.
import { readFileSync } from "node:fs";
import { sleep } from "../lib/browser.mjs";

const measure = readFileSync(new URL("./layout.js", import.meta.url), "utf8").trim().replace(/;$/, "");
/** Narrow, the stacking threshold either side, medium, wide, full screen, and short. */
export const SIZES = [[420, 720], [619, 760], [620, 760], [600, 800], [880, 620], [1200, 800], [1728, 1080], [900, 480]];
/** A drag from full screen to narrow and back, a step at a time. */
const DRAG = [...Array.from({ length: 14 }, (_, i) => [1728 - i * 100, 1080 - i * 25]), ...Array.from({ length: 7 }, (_, i) => [428 + i * 130, 730 - i * 10])];

const frames = (page, n) => page.evaluate(`new Promise((r) => { let i = ${n}; const f = () => (--i ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); })`);

/** Once a task is answered and the panel has settled: the step's title and feedback both in view, without scrolling (layout.js). */
export async function checkAnswered(page) {
  await sleep(300);
  return page.evaluate(`(${measure})(true, true)`);
}

/** Resizes through every size and the drag; returns what broke (each issue once), and puts the window back. */
export async function checkResize(page, [width, height]) {
  const issues = new Set();
  // Someone saving a file the dev server serves reloads the page: that's not the layout's fault.
  await page.evaluate("window.__resizing = true");
  const look = async (settled) => {
    const found = await page.evaluate(`window.__resizing ? (${measure})(${settled}) : null`);
    if (!found) throw new Error("the page reloaded mid-test");
    found.forEach((i) => issues.add(i));
  };
  for (const [w, h] of DRAG) {
    await page.resize(w, h);
    await frames(page, 2);
    await look(false);
  }
  for (const [w, h] of SIZES) {
    await page.resize(w, h);
    await frames(page, 2);
    await look(false);
    await sleep(600);
    await look(true);
  }
  await page.resize(width, height);
  await sleep(600);
  return [...issues];
}
