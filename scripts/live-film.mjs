// Plays saved lessons as a learner would: each step as it opens, then after pressing the live
// scene's first button, twice. One contact sheet per lesson in .coverage/film-<name>.png.
//   node scripts/live-film.mjs fresh-scene-live1-traffic …   [--dark] [--size 420x720]
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";

const args = process.argv.slice(2);
const dark = args.includes("--dark");
const size = args.includes("--size") ? args[args.indexOf("--size") + 1] : "880x620";
const [width, height] = size.split("x").map(Number);
const names = args.filter((a) => !a.startsWith("--") && a !== size);
await needServer(1420);
for (const name of names) {
  const dir = mkdtempSync(join(tmpdir(), "exa-film-"));
  const page = await openPage(`http://localhost:1420/?view=demo&lesson=${name}&auto=1&pace=0&embed`, { width, height, scale: 1, dark });
  const shots = [];
  const shoot = async () => { const f = join(dir, `${shots.length}.png`); writeFileSync(f, await page.screenshot()); shots.push(f); };
  try {
    await sleep(2500);
    const steps = await page.evaluate("exa.workspace.plan.filter((s) => s.id in exa.workspace.steps).map((s) => s.id)");
    for (const step of steps) {
      await page.evaluate(`exa.handle({ op: "go_to_step", workspace: exa.workspace.id, step: ${JSON.stringify(step)} })`);
      await sleep(1600);
      await shoot();
      const at = await page.evaluate("(() => { const r = document.querySelector('.scene iframe')?.getBoundingClientRect(); return r && { x: r.x + 34, y: r.bottom - 23 }; })()");
      if (!at) { await sleep(1500); await shoot(); await shoot(); continue; }
      await page.mouse("mousePressed", at.x, at.y);
      await page.mouse("mouseReleased", at.x, at.y);
      await sleep(2500);
      await shoot();
      await sleep(4500);
      await shoot();
    }
    const out = new URL(`../.coverage/film-${name}${dark ? "-dark" : ""}${size === "880x620" ? "" : "-" + size}.png`, import.meta.url).pathname;
    // Side by side at 60%: a row per step.
    execFileSync("uv", ["run", "--quiet", "--with", "pillow", "python", "-c", `
import sys
from PIL import Image
ims=[Image.open(f).convert("RGB") for f in sys.argv[2:]]
w,h=[int(v*.62) for v in ims[0].size]
o=Image.new("RGB",(3*w,h*((len(ims)+2)//3)),"white")
for i,im in enumerate(ims): o.paste(im.resize((w,h),Image.LANCZOS),(i%3*w,i//3*h))
o.save(sys.argv[1])`, out, ...shots]);
    console.log(name, steps.length, "steps", out, page.errors());
  } finally {
    await page.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
