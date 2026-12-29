import { readFile } from "node:fs/promises";
import { RuntimeInfo, Settings } from "@explore/protocol";
import { paths } from "./paths.ts";

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return undefined;
  }
}

export async function readSettings(): Promise<Settings> {
  const parsed = Settings.safeParse((await readJson(paths.settings())) ?? {});
  return parsed.success ? parsed.data : Settings.parse({});
}

/** The running app's address, if runtime.json exists and its process is alive. */
export async function readRuntime(): Promise<RuntimeInfo | undefined> {
  const parsed = RuntimeInfo.safeParse(await readJson(paths.runtime()));
  if (!parsed.success) return undefined;
  return isAlive(parsed.data.pid) ? parsed.data : undefined;
}

export async function readAppPath(): Promise<string | undefined> {
  if (process.env.EXPLORE_APP) return process.env.EXPLORE_APP;
  const install = (await readJson(paths.install())) as { appPath?: unknown } | undefined;
  return typeof install?.appPath === "string" ? install.appPath : undefined;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}
