import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openBrowser } from "./browser/open.ts";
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
    // Inside a desktop app (Claude's extensions run on its own Electron) execPath is that app, and starting
    // it again would open a second one: the window is served from here instead, until the app closes.
    if (process.versions.electron) return serveHere();
    return detach(process.execPath, [fileURLToPath(import.meta.url), "browser"]);
  }
  if (process.platform === "darwin" && app.endsWith(".app")) return detach("open", ["-g", "-a", app, "--args", "--background"]);
  return detach(app, ["--background"]);
}

async function serveHere(): Promise<void> {
  // Loaded late: both reach back to this file.
  const [{ startHost }, { VERSION }] = await Promise.all([import("./browser/host.ts"), import("./server.ts")]);
  await startHost({ ui: paths.servedUi(), version: VERSION, open: openBrowser });
}

function detach(command: string, args: string[]): void {
  const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.on("error", () => {});
  child.unref();
}
