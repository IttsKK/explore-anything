import { Run } from "./run.ts";
import { keyOf, type Setup } from "./setup.ts";

/**
 * The last few runs, by setup, so undo, sliding back to an earlier value, the
 * ghost and kept paths cost nothing. Shared by every world on the page: two
 * worlds with the same setup share a run.
 */
const SIZE = 12;
const runs = new Map<string, Run>();

export function runFor(setup: Setup): Run {
  const key = keyOf(setup);
  const hit = runs.get(key);
  if (hit) {
    runs.delete(key);
    runs.set(key, hit);
    return hit;
  }
  const run = new Run(key, setup);
  runs.set(key, run);
  while (runs.size > SIZE) runs.delete(runs.keys().next().value!);
  return run;
}

/** Peeks without creating or reordering. */
export const cachedRun = (setup: Setup): Run | undefined => runs.get(keyOf(setup));
