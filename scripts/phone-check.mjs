// Gallery lessons on a phone: how big the words in each picture come out, and which run into each other.
//   node scripts/phone-check.mjs [--only locks,sailing] [--size 390x780] [--out folder]     (needs `pnpm dev:site`; PART=1/3 for a third of it)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep } from "./lib/browser.mjs";
import { ROOT } from "./lib/engine.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const [width, height] = flag("--size", "390x780").split("x").map(Number);
const out = flag("--out", join(ROOT, ".coverage/phone"));
const site = `http://localhost:1430${new URL(JSON.parse(readFileSync(join(ROOT, "protocol/src/project.json"), "utf8")).site).pathname}`;
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
const only = flag("--only", "");
const ids = JSON.parse(readFileSync(join(ROOT, "gallery/order.json"), "utf8")).filter((id) => id !== "rubiks-cube" && (!only || only.split(",").includes(id))).filter((_, i) => i % parts === part - 1);
mkdirSync(out, { recursive: true });

/** Under this, in CSS pixels, words in a picture can't be read on a phone. */
const SMALL = 9;
const LOOK = `(() => {
  const seen = (e) => { for (let g = e; g && g.id !== "stage"; g = g.parentElement) { const s = getComputedStyle(g); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.3) return false; } return true; };
  const svg = document.getElementById("stage"), r = svg.getBoundingClientRect(), k = Math.min(r.width / svg.viewBox.baseVal.width, r.height / svg.viewBox.baseVal.height);
  const words = [...svg.querySelectorAll("text")].filter((t) => t.textContent.trim() && seen(t)).map((t) => { const b = t.getBoundingClientRect(); return { t: t.textContent.trim().slice(0, 30), px: Math.round(parseFloat(getComputedStyle(t).fontSize) * k * 10) / 10, b: [b.left, b.top, b.right, b.bottom] }; });
  const hit = [];
  words.forEach((a, i) => words.slice(i + 1).forEach((c) => { const w = Math.min(a.b[2], c.b[2]) - Math.max(a.b[0], c.b[0]), h = Math.min(a.b[3], c.b[3]) - Math.max(a.b[1], c.b[1]); if (w > 1.5 && h > 3) hit.push(a.t + " / " + c.t); }));
  return { k: Math.round(k * 100) / 100, wide: Math.round(svg.viewBox.baseVal.width * k), words: words.map(({ t, px }) => ({ t, px })), hit };
})()`;

/** Labels that change size or hop while nothing is touched: more than a couple in three seconds is a jitter. */
const STILL = `new Promise((done) => { const seen = new Map(); const n = setInterval(() => { for (const t of document.querySelectorAll("#stage text, #stage [data-boxed]")) { const now = t.style.getPropertyValue("--small") + t.style.translate, was = seen.get(t); if (was && was.now !== now) { was.n++; was.now = now; } else if (!was) seen.set(t, { now, n: 0, t: t.textContent.slice(0, 24) }); } }, 50); setTimeout(() => { clearInterval(n); done([...seen.values()].filter((s) => s.n > 2).map((s) => s.t + " ×" + s.n)); }, 3000); })`;
let steps = 0, jitters = 0, small = 0, all = 0, hits = 0;
const one = async (id) => {
  const page = await openPage(`${site}/play/${id}/`, { width, height, scale: 2, touch: width < 500 || height < 500, waitFor: ".stage iframe" });
  try {
    for (let n = 1; n <= 8; n++) {
      await sleep(2200);
      const look = await page.frame(LOOK).catch(() => undefined);
      if (look) {
        const tiny = look.words.filter((w) => w.px < SMALL);
        steps++; small += tiny.length; all += look.words.length; hits += look.hit.length;
        console.log(`${id} ${n}: picture ${look.wide}px wide, ${tiny.length} of ${look.words.length} words small${look.words.length ? `, smallest ${Math.min(...look.words.map((w) => w.px))}` : ""}${look.hit.length ? `; touching: ${look.hit.slice(0, 4).join("; ")}` : ""}`);
        const jumpy = await page.frame(STILL);
        jitters += jumpy.length;
        if (jumpy.length) console.log(`${id} ${n}: JITTERS ${jumpy.join("; ")}`);
        writeFileSync(join(out, `${id}-${n}.png`), await page.screenshot());
      }
      const on = await page.evaluate(`(() => { const say = (b) => b.textContent.trim(); const all = [...document.querySelectorAll("button")].filter((b) => !b.disabled && b.offsetParent); const b = all.find((b) => /^Skip/.test(say(b))) ?? all.find((b) => /^(Continue|Next)(?! in)/.test(say(b))); if (!b) return false; b.click(); return true; })()`);
      if (!on) break;
    }
  } finally { await page.close(); }
};
const queue = [...ids];
for (let id = queue.shift(); id; id = queue.shift()) await one(id);
console.log(`TOTAL ${steps} pictures: ${small} of ${all} words under ${SMALL}px, ${hits} touching, ${jitters} jittering`);
// Half the words in these pictures were too small before labels grew to fit; one in ten is as good as they get.
process.exit(small > all * 0.15 || hits || jitters ? 1 : 0);
