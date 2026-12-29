import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Everything Explore Anything keeps on disk lives under ~/.explore-anything (override with EXPLORE_HOME). */
export function exploreHome(): string {
  return process.env.EXPLORE_HOME ?? join(homedir(), ".explore-anything");
}

export const paths = {
  home: () => exploreHome(),
  runtime: () => join(exploreHome(), "runtime.json"),
  settings: () => join(exploreHome(), "settings.json"),
  install: () => join(exploreHome(), "install.json"),
  bin: () => join(exploreHome(), "bin"),
  server: () => join(exploreHome(), "bin", "server.mjs"),
  /** The lesson window's built page, for lessons in a browser. */
  ui: () => join(exploreHome(), "ui"),
  /** The window to serve: next to the running server where it was never installed (`npx explore-anything mcp`), else the installed one. */
  servedUi: () => {
    const beside = join(dirname(fileURLToPath(import.meta.url)), "ui");
    return existsSync(join(beside, "index.html")) ? beside : paths.ui();
  },
  workspaces: () => join(exploreHome(), "workspaces"),
  /** What the learner pressed a button to keep, such as a scan that went wrong. */
  recordings: () => join(exploreHome(), "recordings"),
  /** Remote access, kept apart: accept.json (this computer's app takes agents on others), connect.json (agents here use an app on another computer). */
  remote: () => join(exploreHome(), "remote"),
  /** The most recently opened workspace, shared across server restarts. */
  last: () => join(exploreHome(), "last-workspace"),
};
