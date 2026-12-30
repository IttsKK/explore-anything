import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { paths } from "@explore/server/paths";

export interface AgentRecord {
  /** add-mcp agent id, e.g. "claude-code". */
  id: string;
  name: string;
  mcp: boolean;
  /** skills agent id the skill went to, when one was installed. */
  skill?: string;
  /** True when Explore Anything's tool permission was added to Claude Code's settings. */
  settings?: boolean;
  /** From earlier versions: the prompt hook (and permission) were added. */
  hook?: boolean;
}

/** What setup did, so status, update and remove can undo exactly that. */
export interface InstallRecord {
  version: string;
  appPath?: string;
  serverPath: string;
  node: string;
  agents: AgentRecord[];
  /** Set up with --connect: lessons open in the Explore Anything app at this host:port, not here. */
  remoteApp?: string;
  installedAt: string;
}

export async function readRecord(): Promise<InstallRecord | undefined> {
  try {
    return JSON.parse(await readFile(paths.install(), "utf8")) as InstallRecord;
  } catch {
    return undefined;
  }
}

export async function writeRecord(record: InstallRecord): Promise<void> {
  await mkdir(dirname(paths.install()), { recursive: true });
  await writeFile(paths.install(), JSON.stringify(record, null, 2) + "\n");
}

/** Agents connected on an earlier run stay on the record, so remove undoes them too. One that failed this time may still be connected from before. */
export function mergeAgents(before: AgentRecord[] = [], now: AgentRecord[]): AgentRecord[] {
  const merged = new Map(before.map((a) => [a.id, a]));
  for (const a of now) {
    const was = merged.get(a.id);
    merged.set(a.id, { ...was, ...a, mcp: a.mcp || !!was?.mcp });
  }
  return [...merged.values()];
}
