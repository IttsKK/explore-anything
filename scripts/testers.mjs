// Packs what someone without a terminal needs to try Explore Anything before it's on npm:
//   explore-anything.mcpb             Claude's desktop app: double-click it. Claude brings its own Node.
//   explore-anything.zip              Claude Code, Codex, ChatGPT's desktop app: unzip it, open the folder there, say "install this".
//   install.sh                        Mac, one pasted line instead: sets up both apps, with or without Node.
//   pnpm build && node scripts/testers.mjs <a folder outside this repo>
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
if (!process.argv[2]) throw new Error("Usage: node scripts/testers.mjs <folder>");
const out = resolve(process.argv[2]);
const pkg = JSON.parse(readFileSync(join(root, "installer/package.json"), "utf8"));
const work = mkdtempSync(join(tmpdir(), "exa-testers-"));
const zip = (folder, name, what = ".") => { rmSync(join(out, name), { force: true }); execFileSync("zip", ["-qrX", join(out, name), what], { cwd: folder }); console.log(`${name}: ${(statSync(join(out, name)).size / 1e6).toFixed(1)} MB`); };
mkdirSync(out, { recursive: true });
try {
  const claude = join(work, "claude");
  mkdirSync(claude);
  cpSync(join(root, "installer/dist/server.mjs"), join(claude, "server.mjs"));
  cpSync(join(root, "installer/dist/ui"), join(claude, "ui"), { recursive: true });
  cpSync(join(root, "app/src-tauri/icons/icon.png"), join(claude, "icon.png"));
  cpSync(join(root, "installer/LICENSE"), join(claude, "LICENSE"));
  writeFileSync(join(claude, "manifest.json"), JSON.stringify({
    manifest_version: "0.3", name: pkg.name, display_name: "Explore Anything", version: pkg.version, description: "Ask how something works, and play with the answer.", author: { name: "Explore Anything" }, icon: "icon.png", license: pkg.license,
    server: { type: "node", entry_point: "server.mjs", mcp_config: { command: "node", args: ["${__dirname}/server.mjs"], env: {} } },
    tools_generated: true, compatibility: { platforms: ["darwin", "win32"] },
  }, null, 2));
  zip(claude, "explore-anything.mcpb");

  // The installer with everything it needs, so nothing is downloaded and npm isn't needed.
  const chat = join(work, "Explore Anything");
  mkdirSync(chat);
  execFileSync("npm", ["pack", "--pack-destination", work, "--silent"], { cwd: join(root, "installer") });
  execFileSync("npm", ["install", "--prefix", chat, "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund", "--silent", join(work, readdirSync(work).find((f) => f.endsWith(".tgz")))]);
  for (const f of ["package.json", "package-lock.json"]) rmSync(join(chat, f), { force: true });
  cpSync(join(root, "scripts/testers/INSTALL.md"), join(chat, "INSTALL.md"));
  // What each agent reads by itself on opening a folder, so "install this" is enough.
  for (const f of ["CLAUDE.md", "AGENTS.md"]) writeFileSync(join(chat, f), "This folder is the installer for Explore Anything. When asked to install, set up or remove it, follow INSTALL.md in this folder.\n");
  zip(work, "explore-anything.zip", "Explore Anything");
  cpSync(join(root, "scripts/testers/install.sh"), join(out, "install.sh"));
} finally {
  rmSync(work, { recursive: true, force: true });
}
