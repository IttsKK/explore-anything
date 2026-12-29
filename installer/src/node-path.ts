import { realpathSync } from "node:fs";
import { delimiter, join } from "node:path";

/**
 * The node binary to write into agent configs. Prefers the PATH entry that
 * points at the current node (e.g. /opt/homebrew/bin/node) over a versioned
 * path like .../Cellar/node@22/22.23.4_1/bin/node, so upgrades don't break it.
 */
export function stableNodePath(): string {
  const current = safeRealpath(process.execPath);
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, process.platform === "win32" ? "node.exe" : "node");
    if (current && safeRealpath(candidate) === current) return candidate;
  }
  return process.execPath;
}

function safeRealpath(p: string): string | undefined {
  try {
    return realpathSync(p);
  } catch {
    return undefined;
  }
}
