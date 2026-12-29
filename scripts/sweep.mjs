// Visual sweep: renders every case in scripts/sweep-cases.mjs (normal and small
// windows, light and dark) and tiles them into contact sheets to look over at once.
//
//   node scripts/sweep.mjs <out-dir> [--only plot] [--themes light,dark] [--sizes 640x480,400x330]
//
// Needs the dev server (`pnpm dev:web`) and a local Chromium browser (see shot.mjs).
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { cases } from "./sweep-cases.mjs";

const args = process.argv.slice(2);
const out = args[0];
if (!out) throw new Error("Usage: node scripts/sweep.mjs <out-dir> [--only text] [--themes light,dark] [--sizes WxH,...]");
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const only = flag("--only", "");
const themes = flag("--themes", "light,dark").split(",");
const sizes = flag("--sizes", "640x480,400x330").split(",");
mkdirSync(out, { recursive: true });

const shots = [];
for (const c of cases.filter((c) => c.name.includes(only))) {
  for (const size of sizes) {
    for (const theme of themes) {
      const file = join(out, `${c.name}-${size}-${theme}.png`);
      const q = new URLSearchParams({ view: "gallery", kind: c.kind, state: JSON.stringify(c.state), ...(c.display ? { display: JSON.stringify(c.display) } : {}) });
      execFileSync("node", ["scripts/shot.mjs", `http://localhost:1420/?${q}`, file, "--size", size, ...(theme === "dark" ? ["--dark"] : []), "--wait", "1800"], { stdio: "ignore" });
      shots.push(file);
    }
  }
  process.stdout.write(".");
}

// Six to a sheet, labelled, at half size.
for (let i = 0; i * 6 < shots.length; i++) {
  const sheet = join(out, `sheet-${String(i + 1).padStart(2, "0")}.png`);
  const group = shots.slice(i * 6, i * 6 + 6);
  execFileSync("montage", [...group.flatMap((f) => ["-label", f.split("/").pop().replace(".png", ""), f]), "-tile", "2x3", "-geometry", "640x480>+8+8", "-pointsize", "18", sheet]);
  console.log(`\n${sheet}`);
}
