#!/usr/bin/env node
/**
 * Runs the real new-user path against local builds:
 *   build everything → bundle Explore Anything.app → npm pack explore-anything → npx <tarball> setup --app Explore Anything.app
 *
 *   pnpm try                  build, then run setup interactively
 *   pnpm try -- --skip-build  reuse the last build
 *   pnpm try -- --dry-run     anything after `--` is passed to setup
 *   pnpm try:reset            undo it all (remove --purge), for a from-scratch run
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2).filter((a) => a !== "--");
const reset = args.includes("--reset");
const skipBuild = args.includes("--skip-build");
const setupArgs = args.filter((a) => a !== "--reset" && a !== "--skip-build" && a !== "--");

/** Runs a preparation step quietly: one line, and the full output only if it fails. */
function step(label, cmd, cmdArgs, opts = {}) {
  process.stdout.write(`  ${label}…`);
  const r = spawnSync(cmd, cmdArgs, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
  if (r.status !== 0) {
    // Close the open line first so an interrupt or failure never leaves a dangling "label…".
    process.stdout.write(r.signal ? " interrupted\n" : " failed\n\n");
    if (!r.signal) process.stdout.write(`${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? `${r.error.message}\n` : ""}`);
    exit(r.signal ? 130 : (r.status ?? 1));
  }
  process.stdout.write(" done\n");
  return r.stdout ?? "";
}

/** Hands the terminal to a command, as a user would run it. */
function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { stdio: "inherit", cwd: root, ...opts });
  if (r.status !== 0) exit(r.signal ? 130 : (r.status ?? 1));
}

let packDir;
/** Exits after removing the temporary tarball directory. */
function exit(code) {
  if (packDir) rmSync(packDir, { recursive: true, force: true });
  process.exit(code);
}

const cli = join(root, "installer", "dist", "cli.mjs");

if (reset) {
  if (!existsSync(cli)) step("Building the installer", "pnpm", ["--filter", "@explore/server", "--filter", "explore-anything", "build"]);
  run("node", [cli, "remove", "--purge"]);
  exit(0);
}

console.log();
if (!skipBuild) {
  step("Building packages", "pnpm", ["-r", "--if-present", "build"]);
  step("Building the app (this takes a minute)", "pnpm", ["--filter", "@explore/app", "tauri", "build", "--bundles", "app"]);
}

// Ask cargo where it builds: respects CARGO_TARGET_DIR and ~/.cargo/config.toml.
const targetDir = cargoTargetDir() ?? join(root, "app", "src-tauri", "target");
const bundleDir = join(targetDir, "release", "bundle", "macos");
const app = existsSync(bundleDir) ? readdirSync(bundleDir).find((f) => f.endsWith(".app")) : undefined;
if (!app) {
  console.error(`\nNo .app found in ${bundleDir}. Build the app first (drop --skip-build).`);
  exit(1);
}

packDir = mkdtempSync(join(tmpdir(), "explore-anything-"));
step("Packing the installer", "npm", ["pack", "--pack-destination", packDir, "--silent"], { cwd: join(root, "installer") });
console.log();
const tarball = readdirSync(packDir).find((f) => f.endsWith(".tgz"));

// Exactly what a new user runs, except the package comes from the local tarball.
// npm's own chatter (update notices, funding) is noise next to the installer's UI.
const quiet = { ...process.env, npm_config_loglevel: "error", npm_config_update_notifier: "false", npm_config_fund: "false", npm_config_audit: "false" };
run("npx", ["--yes", "--package", join(packDir, tarball), "explore-anything", "setup", "--app", join(bundleDir, app), ...setupArgs], { cwd: tmpdir(), env: quiet });
exit(0);

function cargoTargetDir() {
  // cargo may not be on PATH in non-login shells; rustup's default location is the fallback.
  for (const cargo of ["cargo", join(homedir(), ".cargo", "bin", "cargo")]) {
    const out = spawnSync(cargo, ["metadata", "--format-version", "1", "--no-deps"], { cwd: join(root, "app", "src-tauri"), encoding: "utf8" });
    try {
      return JSON.parse(out.stdout).target_directory;
    } catch {
      // try the next one
    }
  }
  return undefined;
}
