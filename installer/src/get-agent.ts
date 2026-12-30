import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { isCancel, log, select } from "@clack/prompts";
import type { AgentType } from "add-mcp";
import { agent, type Agent } from "./agents.ts";

/**
 * For someone who has no agent yet: installs one of two, with its maker's own installer, once they've picked it.
 * What each needs is said first: neither is any use without an account that covers it.
 */
export interface Offer {
  id: AgentType;
  name: string;
  hint: string;
  /** What starts it, and signs them in the first time. */
  command: string;
  unix: string;
  windows: string;
  docs: string;
}

// Commands and plans from code.claude.com/docs/en/setup, github.com/openai/codex and learn.chatgpt.com/docs/pricing, 30 December 2026.
export const OFFERS: Offer[] = [
  { id: "claude-code", name: "Claude Code", hint: "needs a paid Claude plan", command: "claude", unix: "curl -fsSL https://claude.ai/install.sh | bash", windows: "irm https://claude.ai/install.ps1 | iex", docs: "https://code.claude.com/docs/en/setup" },
  { id: "codex", name: "Codex", hint: "needs a ChatGPT plan that includes it, such as Plus", command: "codex", unix: "curl -fsSL https://chatgpt.com/codex/install.sh | sh", windows: "irm https://chatgpt.com/codex/install.ps1 | iex", docs: "https://github.com/openai/codex" },
];

export function installCommand(offer: Offer, platform: string = process.platform): [string, string[]] {
  return platform === "win32"
    ? ["powershell", ["-NoProfile", "-ExecutionPolicy", "ByPass", "-Command", `$ErrorActionPreference = 'Stop'; ${offer.windows}`]]
    // Without pipefail a failed download would look like a finished install.
    : ["bash", ["-c", `set -o pipefail; ${offer.unix}`]];
}

/** Asks, installs, and returns the agent to connect; nothing if they'd rather not or it failed. */
export async function getAgent(): Promise<{ agent: Agent; command: string } | undefined> {
  log.info("Explore Anything works inside an AI agent, and there isn't one on this computer yet.");
  const picked = await select<string>({
    message: "Install one now?",
    options: [...OFFERS.map((o) => ({ value: o.id as string, label: o.name, hint: o.hint })), { value: "none", label: "Not now" }],
  });
  const offer = isCancel(picked) ? undefined : OFFERS.find((o) => o.id === picked);
  if (!offer) return undefined;
  const [command, args] = installCommand(offer);
  log.step(`Installing ${offer.name} with its own installer: ${process.platform === "win32" ? offer.windows : offer.unix}`);
  // (Codex's would otherwise offer to start it now, before it's connected.)
  const code = await new Promise<number>((done) => {
    const child = spawn(command, args, { stdio: "inherit", env: { ...process.env, CODEX_NON_INTERACTIVE: "1" } });
    child.on("error", () => done(1));
    child.on("exit", (c) => done(c ?? 1));
  });
  if (code) {
    log.error(`${offer.name} didn't install. Its instructions are at ${offer.docs}. Then run this again.`);
    process.exitCode = 1;
    return undefined;
  }
  return { agent: agent(offer.id), command: startsWith(offer) };
}

/** What to type to start it. Claude Code's installer leaves its folder off a new Mac's PATH, where `claude` alone isn't found. */
export function startsWith(offer: Offer, path = process.env.PATH ?? "", platform: string = process.platform): string {
  if (offer.id !== "claude-code" || platform === "win32" || path.split(delimiter).includes(join(homedir(), ".local/bin"))) return offer.command;
  return "~/.local/bin/claude";
}
