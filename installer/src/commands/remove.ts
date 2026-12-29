import { rm } from "node:fs/promises";
import { log, outro, spinner } from "@clack/prompts";
import type { AgentType } from "add-mcp";
import { paths } from "@explore/server/paths";
import { uninstallApp } from "../app.ts";
import type { Options } from "../args.ts";
import { removeClaudeSettings } from "../claude.ts";
import { unconfigureMcp } from "../mcp.ts";
import { readRecord } from "../record.ts";
import { removeConnect, turnOff } from "../remote.ts";
import { removeSkill } from "../skill.ts";

export async function remove(opts: Options): Promise<void> {
  const record = await readRecord();
  if (!record && !opts.purge) {
    log.info("Explore Anything isn't set up on this machine.");
    return;
  }
  if (opts.dryRun) {
    log.info(`Would disconnect ${record?.agents.map((a) => a.name).join(", ") || "nothing"}${opts.purge ? ", remove the app and delete ~/.explore-anything" : ""}.`);
    return;
  }
  const s = spinner();
  s.start("Removing");
  for (const agent of record?.agents ?? []) if (agent.mcp) unconfigureMcp(agent.id as AgentType);
  if (record?.agents.some((a) => a.settings || a.hook)) await removeClaudeSettings().catch(() => {});
  await removeSkill((record?.agents ?? []).flatMap((a) => (a.skill ? [a.skill] : []))).catch(() => {});
  // Remote access goes too: no port left open for agents that were disconnected.
  await turnOff();
  await removeConnect();
  if (opts.purge) {
    await uninstallApp(record?.appPath);
    await rm(paths.home(), { recursive: true, force: true });
  } else {
    await rm(paths.install(), { force: true });
    await rm(paths.bin(), { recursive: true, force: true });
    await rm(paths.ui(), { recursive: true, force: true });
  }
  s.stop("Removed");
  outro(opts.purge ? "Explore Anything and everything it saved are gone." : "Agents disconnected. Your saved workspaces and the app are still here (use --purge to remove them).");
}
