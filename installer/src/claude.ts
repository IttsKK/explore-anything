import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/**
 * Claude Code settings Explore Anything adds (and removes) in ~/.claude/settings.json: a permission
 * rule allowing Explore Anything's tools, so the user isn't asked to approve every teaching move.
 * They draw in the lesson window; share_lesson can also save a lesson file in a folder it's given.
 *
 * Earlier versions also added a UserPromptSubmit hook that ran in every chat. It's gone:
 * agents learn what the learner did from read_activity, as the instructions say, on every
 * agent alike. Setup and removal both clear an old one.
 */
const OLD_HOOK = "server.mjs\" hook";
const ALLOW = "mcp__explore-anything";

interface Entry {
  hooks?: { type?: string; command?: string }[];
}

const settingsPath = () => join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "settings.json");

async function read(): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await readFile(settingsPath(), "utf8")) as Record<string, unknown>;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw new Error(`Couldn't read ${settingsPath()}; left it unchanged.`);
  }
}

const isOldHook = (entry: Entry) => entry.hooks?.some((h) => h.command?.includes(OLD_HOOK)) ?? false;

/** Takes out the prompt hook earlier versions added, leaving the user's own hooks. */
function dropOldHook(settings: Record<string, unknown>): void {
  const hooks = settings.hooks as Record<string, Entry[]> | undefined;
  if (!hooks?.UserPromptSubmit) return;
  const list = hooks.UserPromptSubmit.filter((e) => !isOldHook(e));
  if (list.length) hooks.UserPromptSubmit = list;
  else delete hooks.UserPromptSubmit;
  if (!Object.keys(hooks).length) delete settings.hooks;
}

export async function addClaudeSettings(): Promise<void> {
  const settings = await read();
  const permissions = (settings.permissions ?? {}) as { allow?: string[] };
  if (!permissions.allow?.includes(ALLOW)) settings.permissions = { ...permissions, allow: [...(permissions.allow ?? []), ALLOW] };
  dropOldHook(settings);
  await mkdir(dirname(settingsPath()), { recursive: true });
  await writeFile(settingsPath(), JSON.stringify(settings, null, 2) + "\n");
}

export async function removeClaudeSettings(): Promise<void> {
  const settings = await read();
  dropOldHook(settings);
  const permissions = settings.permissions as { allow?: string[] } | undefined;
  if (permissions?.allow) {
    permissions.allow = permissions.allow.filter((r) => r !== ALLOW);
    if (!permissions.allow.length) delete permissions.allow;
    if (!Object.keys(permissions).length) delete settings.permissions;
  }
  await writeFile(settingsPath(), JSON.stringify(settings, null, 2) + "\n");
}
