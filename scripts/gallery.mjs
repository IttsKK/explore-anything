// The gallery on the public site: gallery/<id>.json (the question and the lesson) and its picture.
//
//   node scripts/gallery.mjs add <share link or lesson file> --id locks --question "How do locks open?" [--by name]
//   node scripts/gallery.mjs shots [id…]     takes the pictures (all of them without ids)
//   node scripts/gallery.mjs card            the preview card for the site and the GitHub repo (1280×640)
//
// A lesson file is a saved lesson (~/.explore-anything/workspaces/…), or one from scripts/coverage.mjs.
// "shot" in an entry says what to do before its picture: { press: false (leave the
// scene's first button), click: "a button's words", wait: seconds, whole: true (no button row to crop) }.
import { execFileSync, spawn } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep } from "./lib/browser.mjs";
import { loadEngine, ROOT } from "./lib/engine.mjs";

const [command, ...args] = process.argv.slice(2);
const flag = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const dir = join(ROOT, "gallery");
/** The browser's own scale (openPage's 0 leaves it alone): an emulated one doesn't reach the sandboxed scene. */
const SCALE = 1.5;
const entries = () => readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "order.json").map((f) => f.slice(0, -5));

if (command === "add") await add();
else if (command === "shots") await shots();
else if (command === "card") await card();
else console.log("Usage: node scripts/gallery.mjs add <link|file> --id … --question … | shots [id…] | card");

async function add() {
  const id = flag("id");
  const question = flag("question");
  if (!args[0] || !/^[a-z0-9-]+$/.test(id ?? "") || !question) throw new Error("add needs a link or file, --id (a-z, 0-9, -) and --question");
  const { engine, kits } = await loadEngine();
  const registry = new engine.Registry(kits);
  const packed = /#([\w-]{20,})/.exec(args[0])?.[1];
  let shared;
  if (packed) shared = await engine.unpackLesson(packed);
  else {
    const file = JSON.parse(readFileSync(args[0], "utf8"));
    let ws;
    if (Array.isArray(file.steps)) {
      ws = engine.createWorkspace(file.title, file.plan, { figures: file.figures === true, ...(file.topic ? { topic: file.topic } : {}) });
      file.steps.forEach((step, i) => (ws = engine.writeStep(ws, ws.plan[i].id, step, registry).workspace));
    } else ws = engine.fromDocument(file);
    shared = engine.toShared(ws);
  }
  engine.fromShared(shared, registry); // Refuses anything a lesson can't be.
  writeFileSync(join(dir, `${id}.json`), `${JSON.stringify({ question, ...(flag("by") ? { by: flag("by") } : {}), lesson: shared }, null, 2)}\n`);
  console.log(`gallery/${id}.json. Now: node scripts/gallery.mjs shots ${id}, play it, and check what it says is true.`);
}

async function shots() {
  const base = `${new URL(JSON.parse(readFileSync(join(ROOT, "protocol/src/project.json"), "utf8")).site).pathname}/`;
  const vite = spawn("pnpm", ["--filter", "@explore/site", "exec", "vite", "--port", "1432", "--strictPort", "--bypass-lock"], { cwd: ROOT, stdio: "ignore", detached: true });
  const url = (path) => `http://localhost:1432${base}${path}`;
  try {
    for (let i = 0; i < 100 && !(await fetch(url("")).then((r) => r.ok, () => false)); i++) await sleep(200);
    if (vite.exitCode !== null) throw new Error("The site didn't start: pnpm --filter @explore/site dev shows why.");
    const ids = args.length ? args : entries();
    // Two at a time: quick, without taking over the computer.
    const next = async () => { for (let id = ids.shift(); id; id = ids.shift()) await shoot(id, url(`play/${id}/`)); };
    await Promise.all([next(), next()]);
  } finally {
    if (vite.exitCode === null) process.kill(-vite.pid);
  }
}

async function shoot(id, url) {
  const { shot = {}, lesson } = JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8"));
  // Explainers are all picture; a lesson's picture shares the window with its steps, so it needs a wider one.
  const page = await openPage(url, { width: lesson.figures ? 900 : 1240, height: 720, scale: 0, flags: [`--force-device-scale-factor=${SCALE}`], waitFor: ".stage" });
  try {
    await sleep(2500);
    if (shot.click) await page.evaluate(`[...document.querySelectorAll('.stage button')].find((b) => b.textContent.trim() === ${JSON.stringify(shot.click)}).click()`);
    else if (shot.press !== false) {
      const at = await page.evaluate("(() => { const r = document.querySelector('.scene iframe')?.getBoundingClientRect(); return r && { x: r.x + 34, y: r.bottom - 23 }; })()");
      if (at) for (const type of ["mousePressed", "mouseReleased"]) await page.mouse(type, at.x, at.y);
    }
    await sleep((shot.wait ?? 3) * 1000);
    // Just the picture: a scene's own buttons and the controls under it stay out.
    const r = await page.evaluate(`(() => {
      const scene = document.querySelector('.scene iframe'), r = (scene ?? document.querySelector('.stage .visual')).getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height - (scene && !${!!shot.whole} ? 46 : 0) };
    })()`);
    // The whole page, cropped here: a clipped screenshot redraws the scene's frame at the wrong size.
    const px = (n) => Math.round(n * SCALE);
    const crop = `crop=${px(r.width)}:${px(r.height)}:${px(r.x)}:${px(r.y)}`;
    const fit = "scale=1200:750:force_original_aspect_ratio=decrease:flags=lanczos,pad=1200:750:(ow-iw)/2:(oh-ih)/2:color=0xf4f5f7";
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", "-", "-vf", `${crop},${fit}`, "-q:v", "4", join(dir, `${id}.jpg`)], { input: await page.screenshot() });
    console.log(id, page.errors().join("; ") || "ok");
  } finally {
    await page.close();
  }
}

/** The site's and repo's own preview: the headline over four of the lessons. */
async function card() {
  const image = (id) => `data:image/jpeg;base64,${readFileSync(join(dir, `${id}.jpg`)).toString("base64")}`;
  const font = readFileSync(join(ROOT, "kits/core/node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2")).toString("base64");
  const html = `<style>@font-face{font-family:F;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:300 900}
    body{margin:0;width:1280px;height:640px;box-sizing:border-box;padding:52px 56px;font-family:F;background:#fff;color:#1d2027;overflow:hidden}
    h1{margin:0;font-size:78px;letter-spacing:-.03em;font-weight:800;line-height:1}p{margin:14px 0 30px;font-size:28px;color:#3d424c}
    div{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}img{width:100%;border-radius:18px;display:block}</style>
    <h1>Your AI can teach you anything</h1><p>Ask how something works. Get something to play with.</p><div>${["locks", "cyclists", "rubiks-cube", "qr-codes", "sailing", "car-engine"].map((id) => `<img src="${image(id)}">`).join("")}</div>`;
  const page = await openPage("about:blank", { width: 1280, height: 640, scale: 1, waitFor: "body" });
  try {
    await page.evaluate(`document.body.outerHTML = ${JSON.stringify(html)}; Promise.all([document.fonts.load("800 78px F"), ...[...document.images].map((i) => i.decode())]).then(() => 1)`);
    await sleep(300);
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", "-", "-q:v", "3", join(dir, "card.jpg")], { input: await page.screenshot() });
  } finally {
    await page.close();
  }
}
