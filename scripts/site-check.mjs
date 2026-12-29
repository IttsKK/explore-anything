// Builds the public site and plays it as visitors would, desktop and phone: the front page, every
// gallery lesson, a lesson carried by its link, and a broken link.
//   node scripts/site-check.mjs [--live]     --live checks the published site instead
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep } from "./lib/browser.mjs";
import { loadEngine, ROOT } from "./lib/engine.mjs";

const site = JSON.parse(readFileSync(join(ROOT, "protocol/src/project.json"), "utf8")).site;
const live = process.argv.includes("--live");
const base = live ? site : `http://127.0.0.1:1433${new URL(site).pathname}`;
const ids = readdirSync(join(ROOT, "gallery")).filter((f) => f.endsWith(".json") && f !== "order.json").map((f) => f.slice(0, -5));
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? "ok " : "BAD"} ${what}`); };

let preview;
if (!live) {
  execFileSync("pnpm", ["--filter", "@explore/site", "build"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
  preview = spawn("pnpm", ["--filter", "@explore/site", "exec", "vite", "preview", "--host", "127.0.0.1", "--port", "1433", "--strictPort"], { cwd: ROOT, stdio: "ignore", detached: true });
}
try {
  for (let i = 0; i < 100 && !(await fetch(`${base}/`).then((r) => r.ok, () => false)); i++) await sleep(200);
  const html = await fetch(`${base}/play/${ids[0]}/`).then((r) => r.text());
  check(html.includes(`${site}/images/${ids[0]}.jpg`) && (html.match(/og:title/g) ?? []).length === 1, "a lesson's page has its own preview card");
  for (const image of ["card", ...ids]) if (!(await fetch(`${base}/images/${image}.jpg`)).headers.get("content-type")?.startsWith("image/")) check(false, `images/${image}.jpg`);

  const { engine } = await loadEngine();
  const { lesson } = JSON.parse(readFileSync(join(ROOT, "gallery/qr-codes.json"), "utf8"));
  const packed = await engine.packLesson(lesson);
  // GitHub, holding one lesson file.
  const github = `{ const real = window.fetch; window.fetch = (url, o) => (/^https:\\/\\/(raw\\.githubusercontent|cdn\\.jsdelivr|gist\\.github)/.test(url) ? Promise.resolve(/ada\\/qr/.test(url) ? new Response(${JSON.stringify(JSON.stringify(lesson))}) : new Response("", { status: 404 })) : real(url, o)); }`;
  const look = async (name, path, size, test, before) => {
    const page = await openPage(`${base}${path}`, { ...size, scale: 1, waitFor: ".stage, .error", ...(before ? { before } : {}) });
    try {
      await sleep(1800);
      const errors = page.errors();
      const fits = await page.evaluate("document.documentElement.scrollWidth <= innerWidth");
      const fine = await page.evaluate(test);
      check(fine && fits && !errors.length, `${name} ${size.width}px${fits ? "" : " (scrolls sideways)"}${errors.length ? ` ${errors.join("; ")}` : ""}`);
    } finally {
      await page.close();
    }
  };
  const DRAWN = "!!document.querySelector('.stage iframe, .stage canvas, .stage svg') && !document.querySelector('.error')";
  const jobs = [];
  for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 780 }]) {
    jobs.push(["front page", "/", size, DRAWN], ["a lesson in its link", `/play/#${packed}`, size, `${DRAWN} && /QR/.test(document.title) && !/something's off/i.test(document.body.innerText)`], ["a lesson in a repo", "/play/?gh=ada/qr/docs/codes.json", size, `${DRAWN} && /QR/.test(document.title) && (innerWidth < 700 || /from ada\\/qr on GitHub/.test(document.body.innerText))`, github], ["a lesson that isn't in the repo", "/play/?gh=ada/gone/a.json", size, "/public repo/.test(document.body.innerText)", github], ["a damaged link", `/play/#${packed.slice(0, 900)}`, size, "/damaged/.test(document.body.innerText)"], ["a link with no lesson", "/play/", size, "/no lesson in it/.test(document.body.innerText)"]);
    for (const id of ids) jobs.push([id, `/play/${id}/`, size, DRAWN]);
  }
  // Two at a time: quick, without taking over the computer.
  const next = async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await look(...job); };
  await Promise.all([next(), next()]);
} finally {
  if (preview && preview.exitCode === null) process.kill(-preview.pid);
}
console.log(bad ? `${bad} problem${bad === 1 ? "" : "s"}.` : "The site works.");
process.exit(bad ? 1 : 0);
