// Launch a local learner session without changing the installed app or MCP configuration.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const question = process.argv.slice(2).join(" ").trim();
if (!question) {
  console.error('Usage: pnpm ask "Why does a four-stroke engine need two turns?"');
  process.exit(1);
}
execFileSync("pnpm", ["--filter", "@explore/server", "build"], { stdio: "inherit" });
const env = { ...process.env, EXPLORE_HOME: mkdtempSync(join(homedir(), ".exa-trial-")),
  AGENT: "claude", AGENT_MODEL: "claude-sonnet-5-5", AGENT_RESUME: "" };
const children = new Set();
function run(cmd, args, stdio = "inherit") {
  const child = spawn(cmd, args, { env, stdio });
  children.add(child);
  child.on("exit", () => children.delete(child));
  child.on("error", err => { console.error(err.message); stop(1); });
  return child;
}
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
process.once("SIGINT", () => stop(0));
process.once("SIGTERM", () => stop(0));
async function ready() {
  try {
    const res = await fetch("http://localhost:1420/@vite/client", { signal: AbortSignal.timeout(800) });
    return res.ok && res.headers.get("content-type")?.includes("javascript");
  } catch { return false; }
}
if (!await ready()) {
  const web = run("pnpm", ["dev:web"]);
  web.on("exit", () => stop(1));
  for (let i = 0; i < 80 && !stopping && !await ready(); i++) await delay(250);
  if (!await ready()) { console.error("Explore Anything web app unavailable on port 1420."); stop(1); }
}
if (!stopping) {
  const hub = run(process.execPath, ["server/scripts/hub.mjs"], ["ignore", "pipe", "inherit"]);
  hub.on("exit", () => stop(1));
  let started = false;
  for await (const line of createInterface({ input: hub.stdout })) {
    if (line.startsWith("open: ")) {
      const url = line.slice(6);
      console.log("Open this private session if the browser doesn't open automatically:", url);
      if (process.platform === "darwin") run("open", [url]);
    } else if (line === "page connected" && !started) {
      started = true;
      const agent = run(process.execPath, ["server/scripts/agent.mjs", question]);
      agent.on("exit", code => {
        if (code) console.error("Claude exited with code", code);
        console.log("Session saved in", env.EXPLORE_HOME, "— press Ctrl+C when finished.");
      });
    } else if (line === "page closed") console.log("Page disconnected. Press Ctrl+C to end the session.");
  }
}
