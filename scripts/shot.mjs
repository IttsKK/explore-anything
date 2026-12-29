// Screenshots a dev page once the workspace has drawn, using any local Chromium
// browser over the DevTools protocol (see lib/browser.mjs).
//
//   node scripts/shot.mjs <url> <out.png> [--size 768x608] [--dark] [--wait 2500] [--eval "js to run first; what it returns is printed"]
//
// The page is the dev server (`pnpm dev:web`), e.g.
//   node scripts/shot.mjs "http://localhost:1420/?view=gallery&kind=math.plot" plot.png --dark
import { writeFileSync } from "node:fs";
import { openPage, sleep } from "./lib/browser.mjs";

const args = process.argv.slice(2);
const [url, out] = args;
if (!url || !out) throw new Error("Usage: node scripts/shot.mjs <url> <out.png> [--size WxH] [--dark] [--wait ms] [--eval js]");
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const [width, height] = flag("--size", "768x608").split("x").map(Number);
const before = flag("--eval", "");

const page = await openPage(url, { width, height, dark: args.includes("--dark") });
try {
  if (before) {
    const result = await page.evaluate(`(async () => { ${before} })()`);
    if (result !== undefined) console.log(JSON.stringify(result));
  }
  await sleep(Number(flag("--wait", "2500")));
  writeFileSync(out, await page.screenshot());
  console.log(`wrote ${out}`);
} finally {
  await page.close();
}
