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

/** Every agent installed on this machine that can run a local MCP server. */
export async function detect(): Promise<Agent[]> {
  const detected = await detectGlobalAgents();
  const skillDirs = new Map(getSupportedAgents().map((a) => [a.id, a.globalSkillsDir]));
  return detected
    .filter((id) => mcpAgents[id].supportedTransports.includes("stdio"))
    .map((id) => {
      const skillId = SKILL_ID[id] ?? id;
      return { id, name: mcpAgents[id].displayName, ...(skillDirs.get(skillId) ? { skill: skillId } : {}) };
    });
}

/** Applies --only / --exclude (comma-separated ids or names, case-insensitive). */
export function filterAgents(all: Agent[], only?: string, exclude?: string): Agent[] {
  const list = (s?: string) => (s ? s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) : []);
  const matches = (a: Agent, keys: string[]) => keys.some((k) => a.id === k || a.name.toLowerCase() === k);
  const onlyKeys = list(only);
  const excludeKeys = list(exclude);
  return all.filter((a) => (!onlyKeys.length || matches(a, onlyKeys)) && !matches(a, excludeKeys));
}
