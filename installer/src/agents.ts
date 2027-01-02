import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import { agents as mcpAgents, detectGlobalAgents, type AgentType } from "add-mcp";
import { getSupportedAgents } from "skills";

export interface Agent {
  /** add-mcp id: how its MCP config is written. */
  id: AgentType;
  name: string;
  /** skills id for its global skills folder, if it has one. */
  skill?: string;
}

/** add-mcp and skills name a few agents differently. */
const SKILL_ID: Partial<Record<AgentType, string>> = {
  hermes: "hermes-agent",
  vscode: "github-copilot",
  "github-copilot-cli": "github-copilot",
  "factory-droid": "droid",
  "kilo-code": "kilo",
  "kimi-code": "kimi-code-cli",
  "cline-cli": "cline",
  "grok-build": "grok",
};

/** add-mcp finds an agent by its settings folder, which these only make once opened: their command is enough. */
const COMMAND: Partial<Record<AgentType, string>> = { antigravity: "agy", devin: "devin", "github-copilot-cli": "copilot" };

function onPath(command: string, path = process.env.PATH ?? ""): boolean {
  const names = process.platform === "win32" ? [`${command}.exe`, `${command}.cmd`] : [command];
  return path.split(delimiter).filter(Boolean).some((dir) => names.some((name) => {
    try { accessSync(join(dir, name), constants.X_OK); return true; } catch { return false; }
  }));
}

/** Most people's first, then the rest as they're found (alphabetical). */
const FIRST: AgentType[] = ["claude-code", "codex", "claude-desktop"];
export function inOrder<T extends { id: string }>(list: T[]): T[] {
  const rank = (a: T) => { const i = FIRST.indexOf(a.id as AgentType); return i < 0 ? FIRST.length : i; };
  return [...list].sort((a, b) => rank(a) - rank(b));
}

/** Every agent installed on this machine that can run a local MCP server. */
export async function detect(): Promise<Agent[]> {
  const found = await detectGlobalAgents();
  const more = (Object.keys(COMMAND) as AgentType[]).filter((id) => !found.includes(id) && onPath(COMMAND[id]!));
  const detected = [...found, ...more];
  return inOrder(detected.filter((id) => mcpAgents[id].supportedTransports.includes("stdio")).map(agent));
}

/** One agent by its id, whether or not it's here yet. */
export function agent(id: AgentType): Agent {
  const skill = SKILL_ID[id] ?? id;
  const has = getSupportedAgents().some((a) => a.id === skill && a.globalSkillsDir);
  return { id, name: id === "codex" ? "Codex / ChatGPT" : mcpAgents[id].displayName, ...(has ? { skill } : {}) };
}

/** What people call them. The ChatGPT desktop app reads the same settings file as Codex. */
const ALIAS: Record<string, string> = { chatgpt: "codex", claude: "claude-desktop" };

/** Applies --only / --exclude (comma-separated ids or names, case-insensitive). */
export function filterAgents(all: Agent[], only?: string, exclude?: string): Agent[] {
  const list = (s?: string) => (s ? s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).map((x) => ALIAS[x] ?? x) : []);
  const matches = (a: Agent, keys: string[]) => keys.some((k) => a.id === k || a.name.toLowerCase() === k);
  const onlyKeys = list(only);
  const excludeKeys = list(exclude);
  return all.filter((a) => (!onlyKeys.length || matches(a, onlyKeys)) && !matches(a, excludeKeys));
}
