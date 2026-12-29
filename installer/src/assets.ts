import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** Files shipped inside the npm package, found relative to dist/cli.mjs (or src/ in development). */
export const assets = {
  server: () => firstExisting([join(here, "server.mjs"), join(here, "..", "dist", "server.mjs"), join(here, "..", "..", "server", "dist", "server.mjs")]),
  ui: () => firstExisting([join(here, "ui"), join(here, "..", "dist", "ui"), join(here, "..", "..", "app", "dist")]),
  skillSource: () => firstExisting([join(here, "..", "skill")]),
};

function firstExisting(candidates: string[]): string {
  return candidates.find((p) => existsSync(p)) ?? candidates[0]!;
}
