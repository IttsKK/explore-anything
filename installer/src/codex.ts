import { readFileSync, writeFileSync } from "node:fs";

const LINE = 'default_tools_approval_mode = "approve"';

/**
 * Codex asks before every MCP tool call unless told otherwise. The user chose to
 * install Explore Anything, so approve its tools up front. They draw in the lesson window;
 * share_lesson can also save a lesson file in a folder it's given.
 * add-mcp doesn't write this key, so it's added to Explore Anything's own section here.
 */
export function approveCodexTools(configPath: string, server = "explore-anything"): void {
  const text = readFileSync(configPath, "utf8");
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.trim() === `[mcp_servers.${server}]`);
  if (start < 0) return;
  let end = lines.findIndex((l, i) => i > start && /^\s*\[/.test(l));
  if (end < 0) end = lines.length;
  if (lines.slice(start, end).some((l) => l.trim().startsWith("default_tools_approval_mode"))) return;
  lines.splice(start + 1, 0, LINE);
  writeFileSync(configPath, lines.join("\n"));
}
