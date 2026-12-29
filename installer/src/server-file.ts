import { chmod, copyFile, cp, mkdir, rename, rm } from "node:fs/promises";
import { paths } from "@explore/server/paths";
import { assets } from "./assets.ts";

/** Copies the bundled MCP server to its fixed path, ~/.explore-anything/bin/server.mjs, and the lesson window beside it. */
export async function installServerFile(): Promise<string> {
  await mkdir(paths.bin(), { recursive: true });
  // Whole or not at all: a window open during an update never finds half of the new files.
  const next = `${paths.ui()}.next`;
  await rm(next, { recursive: true, force: true });
  await cp(assets.ui(), next, { recursive: true });
  await rm(paths.ui(), { recursive: true, force: true });
  await rename(next, paths.ui());
  // Last, so an install that fails never leaves a new server beside an old window.
  await copyFile(assets.server(), paths.server());
  await chmod(paths.server(), 0o755);
  return paths.server();
}
