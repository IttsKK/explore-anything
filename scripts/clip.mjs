// Films real lessons being used, for the README and for posts: the question on top, the lesson
// under it, and a pointer doing what a person would. Nothing is staged beyond the pointer.
//
//   node scripts/clip.mjs [lesson…] [--size 1080x1080] [--out folder]     one mp4 per lesson
//   node scripts/clip.mjs hero                                            docs/media/hero.webp, for the README
//
// Needs ffmpeg, img2webp (for the hero) and a Chromium browser. Starts the site itself.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openPage, sleep } from "./lib/browser.mjs";
import { ROOT } from "./lib/engine.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const hero = args[0] === "hero";
const [W, H] = flag("size", hero ? "960x640" : "1280x800").split("x").map(Number);
const out = flag("out", join(ROOT, ".launch/clips"));
const FPS = 30;

/** What the pointer does. Spots are fractions of the picture ([0,0] top left), or a control's name. */
const PLAY = {
  locks: [["slide", 0, 100, 2.2], ["press", 0], ["wait", 1.6], ["next"], ["wait", 2.4]],
  cyclists: [["wait", 1], ["slide", 8, 95, 2.4], ["wait", 0.8], ["slide", 95, 2, 1.8], ["wait", 1]],
  "qr-codes": [["wait", 0.5], ["drag", [0.46, 0.68], [0.405, 0.575], 1.6], ["wait", 1.3], ["drag", [0.405, 0.575], [0.27, 0.34], 1.4], ["wait", 1.6]],
  "rubiks-cube": [["click", "Use a practice cube"], ["wait", 2.4], ...Array.from({ length: 5 }, () => [["click", "Next"], ["wait", 0.7]]).flat()],
  sailing: [["wait", 1.4], ["slide", 40, 75, 2], ["wait", 0.6], ["press", 0], ["wait", 2]],
  "traffic-jams": [["wait", 1], ["press", 0], ["wait", 7]],
  "car-engine": [["wait", 0.5], ["press", 0], ["wait", 3]],
  "rocket-landing": [["press", 0], ["wait", 9]],
  bowline: [["wait", 0.5], ["press", 0], ["wait", 4]],
};
const names = hero ? ["locks", "cyclists", "qr-codes", "rubiks-cube"] : args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));

const site = JSON.parse(readFileSync(join(ROOT, "protocol/src/project.json"), "utf8")).site;
const base = `http://localhost:1434${new URL(site).pathname}`;
const vite = spawn("pnpm", ["--filter", "@explore/site", "exec", "vite", "--port", "1434", "--strictPort", "--bypass-lock"], { cwd: ROOT, stdio: "ignore", detached: true });
const work = mkdtempSync(join(tmpdir(), "exa-clip-"));
try {
  for (let i = 0; i < 100 && !(await fetch(`${base}/`).then((r) => r.ok, () => false)); i++) await sleep(200);
  const clips = [];
  for (const name of names.length ? names : Object.keys(PLAY)) clips.push(await film(name));
  if (hero) {
    writeFileSync(join(work, "list.txt"), clips.map((c) => `file '${c}'`).join("\n"));
    mkdirSync(join(ROOT, "docs/media"), { recursive: true });
    // GitHub shows images up to 10 MB: 12 frames a second at the size a README is read.
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(work, "list.txt"), "-vf", "setpts=PTS/1.2,fps=12,scale=960:-2:flags=lanczos", join(work, "hero-%04d.png")]);
    const shots = readdirSync(work).filter((f) => /^hero-\d+\.png$/.test(f)).sort().map((f) => join(work, f));
    execFileSync("img2webp", ["-loop", "0", "-lossy", "-q", "58", "-m", "4", "-d", "83", ...shots, "-o", join(ROOT, "docs/media/hero.webp")], { stdio: "ignore" });
    console.log("docs/media/hero.webp");
  } else {
    mkdirSync(out, { recursive: true });
    for (const [i, c] of clips.entries()) {
      const to = join(out, `${(names.length ? names : Object.keys(PLAY))[i]}-${W}x${H}.mp4`);
      execFileSync("cp", [c, to]);
      console.log(to);
    }
  }
} finally {
  if (vite.exitCode === null) process.kill(-vite.pid);
  rmSync(work, { recursive: true, force: true });
}

async function film(name) {
  const { question } = JSON.parse(readFileSync(join(ROOT, `gallery/${name}.json`), "utf8"));
  const page = await openPage(`${base}/play/${name}/`, { width: W, height: H, scale: 0, flags: ["--force-device-scale-factor=1.5", `--window-size=${W},${H}`], waitFor: ".stage" });
  try {
    await page.evaluate(`(() => {
      const css = document.createElement("style");
      css.textContent = "header > * { display: none !important } header { height: 84px !important; justify-content: center } header::before { content: ${JSON.stringify(JSON.stringify(question)).slice(1, -1)}; font-size: ${Math.round(W / 32)}px; font-weight: 750; letter-spacing: -.015em } .workspace .header { height: 14px !important; visibility: hidden } #pointer { position: fixed; z-index: 99; width: 26px; height: 26px; margin: -13px; border-radius: 50%; background: rgb(29 32 39 / .28); box-shadow: 0 0 0 2px #fff; pointer-events: none; transition: scale .12s; left: 60%; top: 60% } #pointer.down { scale: .7; background: rgb(29 32 39 / .5) }";
      document.head.append(css);
      const p = document.createElement("div"); p.id = "pointer"; document.body.append(p);
    })()`);
    await sleep(1800);
    let at = [W * 0.6, H * 0.6];
    const show = (x, y, down) => page.evaluate(`(() => { const p = document.getElementById("pointer"); p.style.left = "${x}px"; p.style.top = "${y}px"; p.classList.toggle("down", ${down}); })()`);
    const go = async (to, seconds, down = false) => {
      const from = at, start = performance.now();
      for (let k = 0; k < 1; ) {
        k = Math.min(1, (performance.now() - start) / 1000 / seconds);
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        at = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
        await Promise.all([show(...at, down), down ? page.mouse("mouseMoved", ...at) : undefined]);
        await sleep(12);
      }
    };
    const down = async () => { await page.mouse("mouseMoved", ...at); await page.mouse("mousePressed", ...at); await show(...at, true); };
    const up = async () => { await page.mouse("mouseReleased", ...at); await show(...at, false); };
    const box = (js) => page.evaluate(`(() => { const el = ${js}; if (!el) return null; const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
    const tap = async (to) => { await go(to, 0.45); await down(); await sleep(110); await up(); };
    const stop = await page.film();
    for (const [what, a, b, seconds] of PLAY[name]) {
      if (what === "wait") await sleep(a * 1000);
      if (what === "press") { const [x, y, , h] = await box("document.querySelector('.scene iframe')"); await tap([x + 34 + a * 100, y + h - 23]); }
      if (what === "click" || what === "next") {
        const r = await box(what === "next" ? "document.querySelector('.caption .next')" : `[...document.querySelectorAll('.stage button')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(a)}))`);
        if (r) await tap([r[0] + r[2] / 2, r[1] + r[3] / 2]);
      }
      if (what === "slide") {
        const [x, y, w, h] = await box("document.querySelector('.stage input[type=range], .stage [role=slider]')");
        const spot = (n) => [x + 9 + ((w - 18) * n) / 100, y + h / 2];
        await go(spot(a), 0.5); await down(); await go(spot(b), seconds, true); await up();
      }
      if (what === "drag") {
        const [x, y, w, h] = await box("document.querySelector('.scene iframe, .stage .visual')");
        await go([x + w * a[0], y + h * a[1]], 0.5); await down(); await go([x + w * b[0], y + h * b[1]], seconds, true); await up();
      }
    }
    const frames = await stop();
    // Frames come when something changes: each lasts until the next.
    const list = frames.map((f, i) => {
      const file = join(work, `${name}-${i}.jpg`);
      writeFileSync(file, f.jpeg);
      return `file '${file}'\nduration ${Math.max(0.001, (frames[i + 1]?.at ?? f.at + 0.4) - f.at).toFixed(4)}`;
    });
    const txt = join(work, `${name}.txt`), mp4 = join(work, `${name}.mp4`);
    writeFileSync(txt, list.join("\n"));
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", txt, "-vf", `fps=${FPS},scale=${Math.round((W * 1.5) / 2) * 2}:-2:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "17", "-preset", "slow", "-movflags", "+faststart", mp4]);
    const errors = page.errors();
    if (errors.length) console.log(name, errors);
    return mp4;
  } finally {
    await page.close();
  }
}
