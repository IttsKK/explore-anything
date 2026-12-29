// Writes licenses.txt: every library and font built into what we ship, with its licence in full.
//   node scripts/licenses.mjs <folder>
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
if (!process.argv[2]) throw new Error("Usage: node scripts/licenses.mjs <folder>");
const listed = JSON.parse(execFileSync("pnpm", ["-r", "licenses", "list", "--prod", "--json"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, shell: process.platform === "win32" }));

const parts = [];
const missing = [];
for (const [license, packages] of Object.entries(listed)) {
  for (const p of packages) {
    p.paths.forEach((path, i) => {
      if (!path || !existsSync(path)) return;
      const files = readdirSync(path).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f) && !/\.(js|ts|json)$/i.test(f));
      const { repository } = JSON.parse(readFileSync(join(path, "package.json"), "utf8"));
      const source = (typeof repository === "string" ? repository : repository?.url)?.replace(/^git\+/, "") ?? p.homepage ?? "";
      if (!files.length) missing.push(p.name);
      parts.push({ name: p.name, text: [`${p.name} ${p.versions[i] ?? p.versions[0]}`, `License: ${license}${p.author ? `, by ${p.author}` : ""}`, `Source: https://www.npmjs.com/package/${p.name}${source ? `, ${source}` : ""}`, ...files.map((f) => `\n${readFileSync(join(path, f), "utf8").trim()}`)].join("\n") });
    });
  }
}
if (parts.length < 20) throw new Error(`Only ${parts.length} libraries found: run pnpm install first`);
parts.sort((a, b) => a.name.localeCompare(b.name));
parts.unshift({ name: "icons", text: `IconOven round icons\n\n${readFileSync(join(root, "kits/core/src/icons/LICENSE"), "utf8").trim()}` });
const intro = "Explore Anything is MIT licensed. It's built with these libraries, fonts and icons, unchanged unless the source says otherwise. Each keeps its own licence.";
writeFileSync(join(resolve(process.argv[2]), "licenses.txt"), `${intro}\n\n${parts.map((p) => p.text).join(`\n\n${"-".repeat(72)}\n\n`)}\n`);
console.log(`licenses.txt: ${parts.length} entries${missing.length ? `; no licence file in ${[...new Set(missing)].join(", ")}` : ""}`);
