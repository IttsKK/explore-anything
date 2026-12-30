// The same as agent.mjs, with Antigravity's command line agent (agy): AGENT=antigravity picks it.
// It has no way to add a server for one run or to swap a connected one, so this tests the Explore
// Anything already set up for it (npx explore-anything setup), pointed at a hidden home: a run
// never reaches your own window or lessons. Install the build you mean to test first.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const prompt = process.argv.slice(2).join(" ");
if (!prompt) throw new Error("Usage: AGENT=antigravity node server/scripts/agent.mjs <prompt>");
const entry = JSON.parse(readFileSync(join(homedir(), ".gemini/config/mcp_config.json"), "utf8")).mcpServers?.["explore-anything"];
if (!entry) throw new Error("Explore Anything isn't set up for Antigravity: run the installer's setup with --only antigravity");
if (entry.env?.EXPLORE_HOME) throw new Error("Antigravity's entry sets its own EXPLORE_HOME, so this run would reach your real window");
const home = process.env.EXPLORE_HOME ?? join(homedir(), ".exa-dev");
const cwd = mkdtempSync(join(tmpdir(), "exa-agent-agy-"));

// Only our tools are allowed without asking; anything else that needs a yes is turned down.
const args = ["-p", prompt, "--settings", JSON.stringify({ permissions: { allow: ["mcp(explore-anything/*)"] } }), "--output-format", "stream-json"];
if (process.env.AGENT_MODEL) args.push("--model", process.env.AGENT_MODEL);

const child = spawn("agy", args, { cwd, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, EXPLORE_HOME: home, EXPLORE_SHARED_ONLY: process.env.EXPLORE_SHARED_ONLY ?? "0" } });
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
  const step = event.step_update, call = step?.tool_info?.parameters;
  if (event.event === "init" && event.conversation_id) console.log(`session ${event.conversation_id}`);
  if (step?.step_type === "tool") {
    const ours = step.tool_name === "call_mcp_tool", name = ours ? call?.ToolName : step.tool_name;
    if (step.state === "ACTIVE") console.log(`\n▶ ${name} ${JSON.stringify((ours ? call?.Arguments : call) ?? {}).slice(0, 1500)}`);
    else {
      const out = step.tool_info?.output, text = typeof out === "string" ? out : JSON.stringify(out ?? step.error ?? "");
      console.log(`tool response bytes ${Buffer.byteLength(text)}`);
      console.log(`◀ ${step.state === "DONE" ? "" : `${step.state} `}${text.slice(0, 600)}`);
    }
  }
  if (event.event === "result") {
    const r = event.result ?? {}, u = r.usage ?? {};
    console.log(`\n── reply (${Math.round(r.duration_seconds ?? 0)}s, tokens out ${u.output_tokens ?? 0}, in ${u.input_tokens ?? 0}, cached ${u.cache_read_tokens ?? 0}) ──\n${r.response ?? ""}`);
    if (r.status && r.status !== "SUCCESS") console.log(`status ${r.status}: ${r.error ?? "no reason given"}`);
  }
}
