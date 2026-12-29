import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readAppPath } from "./files.ts";
import { paths } from "./paths.ts";

/**
 * Starts Explore Anything in the background (nothing shows until a lesson opens): the desktop app where it's
 * installed, otherwise the browser window (browser/host.ts), which every system has.
 * EXPLORE_APP_CMD overrides with a full shell command, for development.
 */
export async function launchApp(): Promise<void> {
  const cmd = process.env.EXPLORE_APP_CMD;
  if (cmd) return detach("/bin/sh", ["-c", cmd]);
  const app = await readAppPath();
  if (!app || !existsSync(app)) {
    if (!existsSync(join(paths.servedUi(), "index.html"))) throw new Error("Explore Anything isn't fully installed. Run `npx explore-anything setup` to finish.");
    return detach(process.execPath, [fileURLToPath(import.meta.url), "browser"]);
  }
  if (process.platform === "darwin" && app.endsWith(".app")) return detach("open", ["-g", "-a", app, "--args", "--background"]);
  return detach(app, ["--background"]);
}

function detach(command: string, args: string[]): void {
  const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.on("error", () => {});
  child.unref();
}
