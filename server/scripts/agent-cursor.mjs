// The same as agent.mjs, with Cursor's command line agent: AGENT=cursor picks it.
// Explore Anything is added for this run only, from a throwaway folder. Cursor has no flag to ignore
// its own settings, so servers in ~/.cursor/mcp.json load too.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const prompt = process.argv.slice(2).join(" ");
if (!prompt) throw new Error("Usage: AGENT=cursor node server/scripts/agent.mjs <prompt>");
const home = process.env.EXPLORE_HOME ?? join(homedir(), ".exa-dev");
const server = new URL("../dist/server.mjs", import.meta.url).pathname;
const cwd = mkdtempSync(join(tmpdir(), "exa-agent-cursor-"));
mkdirSync(join(cwd, ".cursor"));
const env = { EXPLORE_HOME: home, EXPLORE_SHARED_ONLY: process.env.EXPLORE_SHARED_ONLY ?? "0", ...(process.env.EXPLORE_KEEP_PICTURES ? { EXPLORE_KEEP_PICTURES: process.env.EXPLORE_KEEP_PICTURES } : {}) };
writeFileSync(join(cwd, ".cursor/mcp.json"), JSON.stringify({ mcpServers: { "explore-anything": { command: process.execPath, args: [server], env } } }));
// Only our tools are allowed without asking; nothing is there to approve a shell command, so none runs.
writeFileSync(join(cwd, ".cursor/cli.json"), JSON.stringify({ permissions: { allow: ["Mcp(explore-anything:*)"], deny: [] } }));

const args = ["-p", "--output-format", "stream-json", "--trust", "--approve-mcps"];
if (process.env.AGENT_MODEL) args.push("--model", process.env.AGENT_MODEL);
args.push(prompt);

const child = spawn("cursor-agent", args, { cwd, stdio: ["ignore", "pipe", "inherit"] });
const cleanup = () => rmSync(cwd, { recursive: true, force: true });
child.on("exit", (code) => { cleanup(); process.exitCode = code ?? 1; });
child.on("error", (error) => { cleanup(); console.error(error.message); process.exitCode = 1; });
process.once("SIGTERM", () => child.kill());
let pending = "";
child.stdout.on("data", (chunk) => {
  pending += chunk;
  const lines = pending.split("\n");
  pending = lines.pop() ?? "";
  for (const line of lines) if (line.trim().startsWith("{")) show(JSON.parse(line));
});

function show(event) {
  if (event.type === "system" && event.session_id) console.log(`session ${event.session_id}`);
  const call = event.tool_call?.mcpToolCall;
  if (call && event.subtype === "started") console.log(`\n▶ ${call.args.toolName} ${JSON.stringify(call.args.args).slice(0, 1500)}`);
  if (call && event.subtype === "completed") {
    const done = call.result?.success;
    const text = (done?.content ?? []).map((c) => c.text?.text ?? c.text ?? "").join("") || JSON.stringify(call.result ?? "").slice(0, 600);
    console.log(`tool response bytes ${Buffer.byteLength(text)}`);
    console.log(`◀ ${!done || done.isError ? "ERROR " : ""}${text.slice(0, 600)}`);
  }
  if (event.type === "result") {
    const u = event.usage ?? {};
    console.log(`\n── reply (${Math.round((event.duration_ms ?? 0) / 1000)}s, tokens out ${u.outputTokens ?? 0}, in ${u.inputTokens ?? 0}, cached ${u.cacheReadTokens ?? 0}) ──\n${event.result ?? ""}`);
  }
}
