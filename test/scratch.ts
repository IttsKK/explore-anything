import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const made: string[] = [];

/** A fresh temp folder for a test, removed when the test file finishes (see vitest.setup.ts). */
export function scratch(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), `exa-${name}-`));
  made.push(dir);
  return dir;
}

export function cleanScratch(): void {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
}
