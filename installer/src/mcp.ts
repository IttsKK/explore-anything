import { removeServer, upsertServer, type AgentType } from "add-mcp";
import { approveCodexTools } from "./codex.ts";

export const SERVER_NAME = "explore-anything";

/**
 * VS Code's Copilot mode, its default since late 2026, reads Copilot CLI's file; its own mcp.json serves
 * only the older Local mode (code.visualstudio.com/docs/copilot/reference/mcp-configuration).
 */
const ALSO: Partial<Record<AgentType, AgentType[]>> = { vscode: ["github-copilot-cli"] };

/** Points the agent at the installed server: a fixed path, so updates never touch agent configs. */
export function configureMcp(agent: AgentType, node: string, serverPath: string): { ok: boolean; error?: string } {
  const server = { command: node, args: [serverPath] };
  for (const id of [agent, ...(ALSO[agent] ?? [])]) {
    const result = upsertServer(id, SERVER_NAME, server);
    if (!result.success) return { ok: false, error: result.error ?? "unknown error" };
    if (id === "codex" && result.path) approveCodexTools(result.path);
  }
  return { ok: true };
}

export function unconfigureMcp(agent: AgentType): boolean {
  return [agent, ...(ALSO[agent] ?? [])].map((id) => removeServer(id, SERVER_NAME).success).every(Boolean);
}
