// Installs Explore Anything the way a new user does (npm pack → npx explore-anything setup) into an empty home folder,
// with no desktop app, then has an agent open a lesson through the installed server and looks at
// the browser tab it opens. Touches nothing outside a temporary folder. Runs on macOS, Linux and
// Windows; without a Chromium browser it stops after checking the tab was asked for.
//   pnpm build && node scripts/install-check.mjs [--shot out.png]
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const shot = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : undefined;
const win = process.platform === "win32";
const work = mkdtempSync(join(tmpdir(), "exa-install-"));
const home = join(work, "home");
mkdirSync(join(home, ".claude"), { recursive: true });
writeFileSync(join(home, ".claude.json"), "{}");
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: "", EXPLORE_HOME: join(home, ".explore-anything"), npm_config_cache: join(tmpdir(), "exa-npm-cache"), npm_config_update_notifier: "false" };
delete env.CLAUDE_CONFIG_DIR;
const ok = (what) => console.log(`  ✓ ${what}`);
const must = (value, what) => { if (!value) throw new Error(what); ok(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server, page;
try {
  execFileSync("npm", ["pack", "--pack-destination", work, "--silent"], { cwd: join(root, "installer"), shell: win });
  const tarball = join(work, readdirSync(work).find((f) => f.endsWith(".tgz")));
  ok(`packed (${(readFileSync(tarball).length / 1e6).toFixed(1)} MB)`);
  const out = execFileSync("npx", ["--yes", "--package", tarball, "explore-anything", "setup", "--browser", "--only", "claude-code", "-y"], { cwd: work, env, encoding: "utf8", shell: win });
  must(out.includes("Explore Anything is installed"), "setup finished");
  const config = JSON.parse(readFileSync(join(home, ".claude.json"), "utf8"));
  const { command, args } = config.mcpServers["explore-anything"];
  must(args[0].startsWith(home) && existsSync(args[0]), "Claude Code is pointed at the installed server");

  // The "browser": writes down the address it's asked to open.
  const asked = join(work, "asked.txt");
  const opener = join(work, win ? "open.cmd" : "open.sh");
  writeFileSync(opener, win ? `@echo %1> "${asked}"\r\n` : `#!/bin/sh\nprintf %s "$1" > "${asked}"\n`);
  chmodSync(opener, 0o755);
  server = spawn(command, args, { env: { ...env, EXPLORE_BROWSER_CMD: opener }, stdio: ["pipe", "pipe", "inherit"] });
  const waiting = new Map();
  let rest = "", next = 0;
  server.stdout.on("data", (d) => {
    const lines = (rest + d).split("\n");
    rest = lines.pop();
    for (const line of lines.filter(Boolean)) { const m = JSON.parse(line); waiting.get(m.id)?.(m); }
  });
  const rpc = (method, params) => new Promise((r) => { const id = ++next; waiting.set(id, r); server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`); });
  const tool = async (name, args) => { const m = await rpc("tools/call", { name, arguments: args }); const text = m.result?.content?.map((c) => c.text).join("\n") ?? JSON.stringify(m.error); if (m.error || m.result.isError) throw new Error(`${name}: ${text}`); return text; };
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "install-check", version: "1" } });
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  const lesson = JSON.parse(readFileSync(join(root, "docs/examples/area.json"), "utf8"));
  const opening = tool("open_lesson", { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: lesson.title, topic: "Calculus", plan: lesson.plan, form: "lesson" });
  for (let i = 0; i < 100 && !existsSync(asked); i++) await sleep(100);
  await sleep(200);
  const url = readFileSync(asked, "utf8").trim().replaceAll('"', "");
  must(/^http:\/\/127\.0\.0\.1:\d+\/w\/.+key=/.test(url), "opening a lesson opens a browser tab");
  const { openPage } = await import("./lib/browser.mjs");
  page = await openPage(url, { width: 1000, height: 660, scale: 2 }).catch((e) => { if (/No Chromium/.test(e.message)) return undefined; throw e; });
  if (!page) { opening.catch(() => {}); console.log("  – no Chromium browser here: stopped before drawing it"); }
  else {
    const id = /ws-[a-z0-9-]+/i.exec(await opening)[0];
    ok("the tab answers the agent");
    for (const [i, step] of lesson.steps.entries()) await tool("write_step", { workspace: id, step: `s${i + 1}`, ...step });
    await sleep(2500);
    must(existsSync(join(env.EXPLORE_HOME, "workspaces", `${id}.json`)), "the lesson is saved");
    must((await page.evaluate("document.querySelector('.stage svg, .stage canvas') ? 'yes' : ''")) === "yes", "the picture is drawn");
    must((await page.evaluate("document.title")) === lesson.title && !(await page.evaluate("location.href")).includes("key="), "the tab is named, and its key is gone from the address");
    if (shot) writeFileSync(shot, await page.screenshot());
    await page.evaluate("void location.reload()");
    await sleep(2500);
    must((await tool("read_activity", { workspace: id })).length > 20, "it survives a reload");
    await page.evaluate("void location.assign('/home')");
    await sleep(2000);
    must((await page.evaluate("document.body.innerText")).includes(lesson.title), "home lists it");
    must(!page.errors().length, `no errors on the page ${page.errors().join("; ")}`);
  }
  // An agent set up by hand (or by the plugin) runs the package itself, with nothing installed.
  const alone = execFileSync("npx", ["--yes", "--package", tarball, "explore-anything", "mcp"], { cwd: work, env: { ...env, EXPLORE_HOME: join(work, "alone") }, encoding: "utf8", shell: win, input: `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } } })}\n` });
  must(JSON.parse(alone.trim().split("\n")[0]).result?.serverInfo, "npx explore-anything mcp answers with nothing else on stdout");
  const bye = execFileSync("npx", ["--yes", "--package", tarball, "explore-anything", "remove", "--purge"], { cwd: work, env, encoding: "utf8", shell: win });
  must(/gone/.test(bye) && !existsSync(env.EXPLORE_HOME) && !JSON.parse(readFileSync(join(home, ".claude.json"), "utf8")).mcpServers?.["explore-anything"], "remove leaves nothing behind");
  console.log("Install works.");
} catch (e) {
  console.error(`  ✗ ${e.message}`);
  process.exitCode = 1;
} finally {
  await page?.close();
  server?.kill();
  // The browser host it started stops too: its process id is in runtime.json while it runs.
  try { process.kill(JSON.parse(readFileSync(join(env.EXPLORE_HOME, "runtime.json"), "utf8")).pid); } catch {}
  await sleep(300);
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
process.exit();
