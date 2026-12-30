// The same as agent.mjs, with Codex instead of Claude Code: AGENT=codex picks it.
// The run ignores this machine's Codex config (other servers, settings) and adds only
// Explore Anything, as a learner's install does; Codex's own skills folder still loads, as it would.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const prompt = process.argv.slice(2).join(" ");
if (!prompt) throw new Error("Usage: AGENT=codex node server/scripts/agent.mjs <prompt>");
const home = process.env.EXPLORE_HOME ?? join(homedir(), ".exa-dev");
const server = new URL("../dist/server.mjs", import.meta.url).pathname;
const cwd = mkdtempSync(join(tmpdir(), "exa-agent-codex-"));

const toml = (v) => JSON.stringify(v);
const config = {
  "mcp_servers.explore-anything.command": toml(process.execPath),
  "mcp_servers.explore-anything.args": `[${toml(server)}]`,
  "mcp_servers.explore-anything.env": `{ EXPLORE_HOME = ${toml(home)}, EXPLORE_SHARED_ONLY = ${toml(process.env.EXPLORE_SHARED_ONLY ?? "0")} }`,
  "mcp_servers.explore-anything.default_tools_approval_mode": toml("approve"),
  approval_policy: toml("never"),
};
const args = ["exec", "--json", "--ephemeral", "--ignore-user-config", "--skip-git-repo-check", "-C", cwd];
for (const [k, v] of Object.entries(config)) args.push("-c", `${k}=${v}`);
if (process.env.AGENT_EFFORT) args.push("-c", `model_reasoning_effort=${toml(process.env.AGENT_EFFORT)}`);
if (process.env.AGENT_MODEL) args.push("-m", process.env.AGENT_MODEL);
args.push(prompt);

const started = Date.now();
const child = spawn("codex", args, { cwd, stdio: ["ignore", "pipe", "inherit"] });
const cleanup = () => rmSync(cwd, { recursive: true, force: true });
child.on("exit", (code) => { cleanup(); process.exitCode = code ?? 1; });
child.on("error", (error) => { cleanup(); console.error(error.message); process.exitCode = 1; });
process.once("SIGTERM", () => child.kill());
let pending = "";
let reply = "";
child.stdout.on("data", (chunk) => {
  pending += chunk;
  const lines = pending.split("\n");
  pending = lines.pop() ?? "";
  for (const line of lines) if (line.trim().startsWith("{")) show(JSON.parse(line));
});

function show(event) {
  const item = event.item;
  if (event.type === "thread.started") console.log(`session ${event.thread_id}`);
  if (item?.type === "mcp_tool_call" && event.type === "item.started") console.log(`\n▶ ${item.tool} ${JSON.stringify(item.arguments).slice(0, 1500)}`);
  if (item?.type === "mcp_tool_call" && event.type === "item.completed") {
    const text = (item.result?.content ?? []).map((c) => c.text ?? "").join("") || item.error?.message || "";
    console.log(`tool response bytes ${Buffer.byteLength(text)}`);
    console.log(`◀ ${item.error ? "ERROR " : ""}${text.slice(0, 600)}`);
  }
  if (item?.type === "agent_message" && event.type === "item.completed") reply += `${item.text}\n`;
  if (event.type === "turn.completed") {
    const u = event.usage ?? {};
    const fresh = (u.input_tokens ?? 0) - (u.cached_input_tokens ?? 0);
    const secs = Math.round((Date.now() - started) / 1000);
    console.log(`\n── reply (${secs}s, tokens out ${u.output_tokens ?? 0}, in ${fresh}, cached ${u.cached_input_tokens ?? 0}) ──\n${reply}`);
  }
}
