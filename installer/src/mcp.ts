import { removeServer, upsertServer, type AgentType } from "add-mcp";
import { approveCodexTools } from "./codex.ts";

export const SERVER_NAME = "explore-anything";

/** Points the agent at the installed server: a fixed path, so updates never touch agent configs. */
export function configureMcp(agent: AgentType, node: string, serverPath: string): { ok: boolean; error?: string } {
  const result = upsertServer(agent, SERVER_NAME, { command: node, args: [serverPath] });
  if (!result.success) return { ok: false, error: result.error ?? "unknown error" };
  if (agent === "codex" && result.path) approveCodexTools(result.path);
  return { ok: true };
}

export function unconfigureMcp(agent: AgentType): boolean {
  return removeServer(agent, SERVER_NAME).success;
}
