// Records a clip the way a learner does, in a hidden browser: Share, Record a clip, play with the
// lesson, Done, then saves it as a video and as a GIF and checks both files are real.
//
//   node scripts/clip-check.mjs [url] [--out folder] [--size WxH] [--dark]
//
// Needs the dev server (`pnpm dev:web`) and ffprobe.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const url = args[0]?.startsWith("http") ? args[0] : "http://localhost:1420/?view=demo&lesson=fresh-scene-show-windtunnel&auto=1&pace=0&embed";
const out = flag("out", ".coverage/clip-check");
const [width, height] = flag("size", "900x640").split("x").map(Number);
const seconds = Number(flag("seconds", 4));
mkdirSync(out, { recursive: true });

await needServer(1420);
const page = await openPage(url, { width, height, scale: 0, dark: args.includes("--dark"), waitFor: ".stage", flags: ["--auto-accept-this-tab-capture", "--force-device-scale-factor=2", // The hidden window's own top bar takes some of its height.
  `--window-size=${width},${height + 87}`] });
const box = (js) => page.evaluate(`(() => { const r = (${js})?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height] : null; })()`);
const click = async ([x, y]) => { await page.mouse("mouseMoved", x, y); await sleep(60); await page.mouse("mousePressed", x, y); await sleep(60); await page.mouse("mouseReleased", x, y); };
const button = (text) => `[...document.querySelectorAll("button")].find((b) => b.textContent.includes(${JSON.stringify(text)}))`;
const shot = async (name) => writeFileSync(join(out, `${name}.png`), await page.screenshot());
const until = async (js, ms) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(150)) if (await page.evaluate(js)) return; throw new Error(`Never happened: ${js}\n${await page.evaluate("document.querySelector('.workspace')?.innerText.slice(0, 600)")}`); };
let failed = false;
try {
  await until(`!!document.querySelector(".stage [data-item]")`, 15_000);
  await sleep(2500);
  // What gets saved, kept in the page instead of downloaded.
  await page.evaluate(`HTMLAnchorElement.prototype.click = function () { window.__saved = fetch(this.href).then((r) => r.arrayBuffer()).then((b) => { let s = ""; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return { name: this.download, data: btoa(s) }; }); }; 0`);
  await page.mouse("mouseMoved", width / 2, 12);
  await sleep(300);
  await click(await box(`document.querySelector("[data-share]")`));
  await sleep(300);
  await shot("panel");
  await click(await box(button("Record a clip")));
  await until(`document.querySelector(".strip .on")`, 8000);
  const [x, y, w, h] = await box(`document.querySelector(".stage")`);
  for (let i = 0; i < seconds * 25; i++) {
    const a = i / 14;
    await page.mouse(i === 25 ? "mousePressed" : i === 60 ? "mouseReleased" : "mouseMoved", x + Math.cos(a) * w * 0.25, y + Math.sin(a) * h * 0.2);
    if (i === 40) await shot("recording");
    await sleep(40);
  }
  await click(await box(button("Done")));
  await until(`document.querySelector(".editor canvas")`, 4000);
  await sleep(700);
  await shot("editor");
  for (const what of ["Save video", "Save GIF"]) {
    const t0 = Date.now();
    await page.evaluate("window.__saved = undefined");
    await click(await box(button(what)));
    await until("!!window.__saved", 60_000);
    const { name, data } = await page.evaluate("window.__saved");
    const file = join(out, name);
    writeFileSync(file, Buffer.from(data, "base64"));
    const info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_entries", "stream=codec_name,width,height,nb_read_frames:format=duration,size", "-of", "json", file], { encoding: "utf8" }));
    const s = info.streams[0];
    console.log(`✓ ${file}: ${s.codec_name} ${s.width}x${s.height}, ${s.nb_read_frames} frames, ${Number(info.format.duration).toFixed(1)}s, ${(info.format.size / 1e6).toFixed(2)} MB, made in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    if (Number(s.nb_read_frames) < seconds * 6) throw new Error("Too few frames");
  }
  await shot("saved");
  const errors = page.errors();
  if (errors.length) throw new Error(errors.join("\n"));
} catch (e) {
  failed = true;
  console.log("✗", e.message);
  await shot("failed").catch(() => {});
} finally {
  await page.close();
}
process.exit(failed ? 1 : 0);
