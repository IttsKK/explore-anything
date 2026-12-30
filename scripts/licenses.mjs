// Writes licenses.txt: every library and font built into what we ship, with its licence in full.
//   node scripts/licenses.mjs <folder> [--app]     --app adds what the Mac app is built with (needs cargo)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
if (!process.argv[2]) throw new Error("Usage: node scripts/licenses.mjs <folder>");
const listed = JSON.parse(execFileSync("pnpm", ["-r", "licenses", "list", "--prod", "--json"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, shell: process.platform === "win32" }));

/** For a library that says it's MIT and ships no file saying so. */
const MIT = (who) => `\nCopyright (c) ${who} authors\n\n${readFileSync(join(root, "LICENSE"), "utf8").split("\n").slice(4).join("\n").trim()}`;
const parts = [];
const missing = [];
if (process.argv.includes("--app")) {
  const { packages, resolve: graph, workspace_members } = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", "aarch64-apple-darwin"], { cwd: join(root, "app/src-tauri"), encoding: "utf8", maxBuffer: 1 << 28 }));
  // What ends up in the app: normal dependencies, all the way down. Not what only builds or tests it.
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const used = new Set(), next = [...workspace_members];
  for (let id = next.pop(); id; id = next.pop()) if (!used.has(id)) { used.add(id); for (const d of nodes.get(id)?.deps ?? []) if (d.dep_kinds.some((k) => !k.kind)) next.push(d.pkg); }
  for (const p of packages) {
    if (!used.has(p.id) || workspace_members.includes(p.id)) continue;
    const dir = dirname(p.manifest_path);
    const files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice|unlicense)/i.test(f) && statSync(join(dir, f)).isFile());
    if (!files.length && !/MIT/.test(p.license)) missing.push(p.name);
    parts.push({ name: p.name, text: [`${p.name} ${p.version} (Rust)`, `License: ${p.license ?? "see below"}`, `Source: https://crates.io/crates/${p.name}${p.repository ? `, ${p.repository}` : ""}`, ...(files.length || !/MIT/.test(p.license) ? files.map((f) => `\n${readFileSync(join(dir, f), "utf8").trim()}`) : [MIT(p.name)])].join("\n") });
  }
}
for (const [license, packages] of Object.entries(listed)) {
  for (const p of packages) {
    p.paths.forEach((path, i) => {
      if (!path || !existsSync(path)) return;
      const files = readdirSync(path).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f) && !/\.(js|ts|json)$/i.test(f));
      const { repository } = JSON.parse(readFileSync(join(path, "package.json"), "utf8"));
      const source = (typeof repository === "string" ? repository : repository?.url)?.replace(/^git\+/, "") ?? p.homepage ?? "";
      if (!files.length && !/MIT/.test(license)) missing.push(p.name);
      parts.push({ name: p.name, text: [`${p.name} ${p.versions[i] ?? p.versions[0]}`, `License: ${license}${p.author ? `, by ${p.author}` : ""}`, `Source: https://www.npmjs.com/package/${p.name}${source ? `, ${source}` : ""}`, ...(files.length || !/MIT/.test(license) ? files.map((f) => `\n${readFileSync(join(path, f), "utf8").trim()}`) : [MIT(p.name)])].join("\n") });
    });
  }
}
if (parts.length < 20) throw new Error(`Only ${parts.length} libraries found: run pnpm install first`);
parts.sort((a, b) => a.name.localeCompare(b.name));
parts.unshift({ name: "icons", text: `IconOven round icons\n\n${readFileSync(join(root, "kits/core/src/icons/LICENSE"), "utf8").trim()}` });
const intro = "Explore Anything is MIT licensed. It's built with these libraries, fonts and icons, unchanged unless the source says otherwise. Each keeps its own licence.";
writeFileSync(join(resolve(process.argv[2]), "licenses.txt"), `${intro}\n\n${parts.map((p) => p.text).join(`\n\n${"-".repeat(72)}\n\n`)}\n`);
console.log(`licenses.txt: ${parts.length} entries${missing.length ? `; no licence file in ${[...new Set(missing)].join(", ")}` : ""}`);
