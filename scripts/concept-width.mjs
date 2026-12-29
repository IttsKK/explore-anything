// Concept-page width gate: a kit's concept page (kits/<id>/idea/index.html)
// must fit a phone and a laptop. At 420 and 1200 px wide it fails on
// - the page scrolling sideways (its content wider than the window), and
// - any element reaching past the window's edge that nothing clips: text cut off at the side.
//   A wide code block or table that scrolls inside its own box is fine.
//
//   node scripts/concept-width.mjs [kit…] [--port 1420]      every kit with an idea/ page, or those named
//
// Needs the dev server on the port. One browser at a time; exits 1 if any page fails.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";
import { ROOT } from "./lib/engine.mjs";

const args = process.argv.slice(2);
const port = args.includes("--port") ? args[args.indexOf("--port") + 1] : "1420";
const named = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--port");
const ids = named.length ? named : readdirSync(join(ROOT, "kits")).filter((id) => existsSync(join(ROOT, "kits", id, "idea", "index.html")));
export const WIDTHS = [[420, 900], [1200, 800]];

/** Runs in the page: what reaches past the window's sides, outermost first, each once. */
export const measure = () => {
  const w = document.documentElement.clientWidth;
  const out = [];
  const page = document.documentElement.scrollWidth;
  if (page > w + 1) out.push(`the page scrolls sideways: ${page}px of content in a ${w}px window`);
  const name = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "";
    const head = el.closest("section, article")?.querySelector("h2, h3")?.textContent?.trim().slice(0, 40);
    const text = el.textContent?.trim().replace(/\s+/g, " ").slice(0, 30);
    return `${el.tagName.toLowerCase()}${id}${cls}${text ? ` "${text}"` : ""}${head ? ` (in "${head}")` : ""}`;
  };
  // An ancestor that clips sideways (overflow other than visible) keeps what's inside it in its box.
  const clipped = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX !== "visible" || s.contain.includes("paint")) {
        const r = p.getBoundingClientRect();
        if (r.left >= -1 && r.right <= w + 1) return true;
      }
    }
    return false;
  };
  const seen = [];
  for (const el of document.body.querySelectorAll("*")) {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || s.position === "fixed") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const past = Math.max(r.right - w, -r.left);
    if (past <= 1 || clipped(el) || seen.some((o) => o.contains(el))) continue;
    seen.push(el);
    out.push(`${name(el)} reaches ${Math.round(past)}px past the ${r.right - w > 1 ? "right" : "left"} edge (${Math.round(r.width)}px wide)`);
  }
  return out.slice(0, 12);
};

/** Opens one concept page at each width; returns what's too wide. */
export async function checkWidth(id, port) {
  const issues = [];
  for (const [width, height] of WIDTHS) {
    let page;
    try {
      page = await openPage(`http://localhost:${port}/__studio/kits/${id}/idea/index.html`, { width, height, scale: 1, waitFor: "body" });
      // Mockups draw from page.js once fonts and frames load.
      await page.evaluate("document.fonts.ready.then(() => new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r))))");
      await sleep(1200);
      issues.push(...(await page.evaluate(`(${measure})()`)).map((i) => `${width}px: ${i}`));
    } catch (e) {
      issues.push(`${width}px: couldn't check (${e.message})`);
    } finally {
      await page?.close();
    }
  }
  return issues;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await needServer(port);
  let bad = 0;
  for (const id of ids) {
    const issues = await checkWidth(id, port);
    bad += issues.length;
    console.log(issues.length ? `✗ ${id}\n  ${issues.join("\n  ")}` : `✓ ${id}`);
  }
  process.exit(bad ? 1 : 0);
}
