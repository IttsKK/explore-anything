import { execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const loginFile = () => join(homedir(), "Library/LaunchAgents/dev.exploreanything.remote.plist");

// Run once per login. No KeepAlive: explicitly quitting Explore Anything must stop remote access.
export function loginJob(app: string) {
  const args = ["-g", "-a", app, "--args", "--background"];
  const strings = [join(app, "Contents/MacOS/explore-anything"), "--background"].map(arg =>
    "<string>" + arg.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") + "</string>");
  return { args, plist: `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>dev.exploreanything.remote</string>
<key>AssociatedBundleIdentifiers</key><array><string>dev.exploreanything.app</string></array>
<key>ProgramArguments</key><array>${strings.join("")}</array>
<key>RunAtLoad</key><true/>
</dict></plist>` };
}

export async function startRemote(app: string | undefined) {
  if (process.env.EXPLORE_HOME || process.platform !== "darwin" || !app?.endsWith(".app")) return false;
  const { args, plist } = loginJob(app);
  execFileSync("/usr/bin/open", args, { timeout: 10000, stdio: "ignore" });
  await mkdir(dirname(loginFile()), { recursive: true });
  await writeFile(loginFile(), plist, { mode: 0o600 });
  return true;
}

export async function removeLoginJob() {
  if (!process.env.EXPLORE_HOME && process.platform === "darwin") await rm(loginFile(), { force: true });
}
