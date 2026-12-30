// Runs a real agent (Claude Code, headless) against Explore Anything through the dev hub,
// printing each Explore Anything tool call and the agent's reply. Dev and testing only.
//
//   node server/scripts/hub.mjs                 (and open the printed page URL)
//   node server/scripts/agent.mjs "Why does a minor chord sound sad?"
//   AGENT_MODEL=sonnet node server/scripts/agent.mjs "..."   (optional model)
//   AGENT_RESUME=<session id> continues a conversation.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const prompt = process.argv.slice(2).join(" ");
if (!prompt) throw new Error("Usage: node server/scripts/agent.mjs <prompt>");
// AGENT=codex, cursor or antigravity runs that one instead (agent-codex.mjs and so on).
if (["codex", "cursor", "antigravity"].includes(process.env.AGENT)) {
  await import(`./agent-${process.env.AGENT}.mjs`);
  // The imported script owns the child process and exit status.
} else {
  runClaude();
}

function runClaude() {
  const home = process.env.EXPLORE_HOME ?? join(homedir(), ".exa-dev");
  const server = new URL("../dist/server.mjs", import.meta.url).pathname;
  const config = join(mkdtempSync(join(tmpdir(), "exa-agent-")), "mcp.json");
  writeFileSync(config, JSON.stringify({ mcpServers: { "explore-anything": { command: process.execPath, args: [server], env: { EXPLORE_HOME: home, EXPLORE_SHARED_ONLY: process.env.EXPLORE_SHARED_ONLY ?? "0", ...(process.env.EXPLORE_KEEP_PICTURES ? { EXPLORE_KEEP_PICTURES: process.env.EXPLORE_KEEP_PICTURES } : {}) } } } }));

  // A clean agent, like a learner's fresh install: none of this machine's settings, hooks,
  // plugins, skills, CLAUDE.md or memory (only local settings load, and the run folder has
  // none), so nothing about how Explore Anything was built leaks into the lesson.
  const clean = ["--setting-sources", "local", "--disable-slash-commands"];
  const args = ["-p", prompt, ...clean, "--mcp-config", config, "--strict-mcp-config", "--allowedTools", "mcp__explore-anything", "--output-format", "stream-json", "--verbose"];
  if (process.env.AGENT_MODEL) args.push("--model", process.env.AGENT_MODEL);
  if (process.env.AGENT_RESUME) args.push("--resume", process.env.AGENT_RESUME);

  const child = spawn("claude", args, { cwd: join(config, ".."), stdio: ["ignore", "pipe", "inherit"] });
  // The config folder is only for this run.
  const cleanup = () => rmSync(join(config, ".."), { recursive: true, force: true });
  child.on("exit", (code) => { cleanup(); process.exitCode = code ?? 1; });
  child.on("error", (error) => { cleanup(); console.error(error.message); process.exitCode = 1; });
  process.once("SIGTERM", () => child.kill());
  let pending = "";
  child.stdout.on("data", (chunk) => {
    pending += chunk;
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) show(JSON.parse(line));
  });

  function show(event) {
    if (event.type === "system" && event.subtype === "init") {
      console.log(`session ${event.session_id}`);
      if (event.model) console.log(`model ${event.model}`);
    }
    for (const block of event.message?.content ?? []) {
      if (block.type === "tool_use") console.log(`\n▶ ${block.name.replace("mcp__explore-anything__", "")} ${JSON.stringify(block.input).slice(0, 1500)}`);
      if (block.type === "tool_result") {
        const text = Array.isArray(block.content) ? block.content.map((c) => c.text ?? "").join("") : String(block.content);
        console.log(`tool response bytes ${Buffer.byteLength(text)}`);
        console.log(`◀ ${block.is_error ? "ERROR " : ""}${text.slice(0, 600)}`);
      }
    }
    if (event.type === "result") console.log(`\n── reply (${Math.round(event.duration_ms / 1000)}s, ${tokens(event.usage)}) ──\n${event.result}`);
  }

  /** The run's tokens: written by the model, read fresh, read from cache (scripts/tokens.mjs reads this line). */
  function tokens(u) {
    if (!u) return "tokens ?";
    const fresh = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
    return `tokens out ${u.output_tokens ?? 0}, in ${fresh}, cached ${u.cache_read_input_tokens ?? 0}`;
  }
}
