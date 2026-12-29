import type { ComponentContext } from "@explore/kit-core";
import { untrack } from "svelte";
import type { Blend } from "./moment.ts";
import { cleared, nowValues, runValues, stale } from "./publish.ts";
import type { Runner } from "./runner.svelte.ts";
import { RUN_KEYS } from "./spec.ts";

/** How long a worked-out run must stay the same before its whole-run numbers are published. */
const STEADY_MS = 120;

interface World {
  key: () => string;
  ids: () => string[];
  blend: () => Blend | undefined;
  t: () => number;
  until: () => number;
  main: Runner;
  ghost: Runner;
  ghostOn: () => boolean;
}

/**
 * What a world publishes: the moment on screen, and once a run is worked out, its
 * whole-run numbers. Call it while a component starts (it sets up effects).
 */
export function publishWorld(w: World, ctx: Pick<ComponentContext, "publish">): void {
  let lastRun: Record<string, number | null> = {};
  // A new run clears the old whole-run numbers first: the runtime keeps what was published
  // across a step change, and the last step's numbers mustn't meet this step's goal. Only a
  // new run does: anything else that changes (a ghost, a label) leaves them be.
  $effect(() => {
    void w.key();
    untrack(() => {
      ctx.publish(stale(w.ids(), RUN_KEYS));
      lastRun = {};
    });
  });
  $effect(() => {
    const blend = w.blend();
    if (!blend) return;
    const values = nowValues(blend, w.t());
    untrack(() => ctx.publish(values));
  });
  $effect(() => {
    if (!w.main.settled || !w.main.shown) return;
    const run = w.main.shown;
    const ghostRun = w.ghostOn() && w.ghost.shown && w.ghost.settled ? w.ghost.shown : undefined;
    const until = w.until();
    // Only a run that stays put counts: a step arriving shows its first frame with the old values
    // before they glide, and that passing run mustn't meet a goal. Measuring waits too, so runs
    // streaming past during a glide cost nothing.
    const timer = setTimeout(() => {
      const values = { ...runValues(run, until), ...(ghostRun ? runValues(ghostRun, until, "ghost.") : {}) };
      const out = cleared(lastRun, values);
      lastRun = values as Record<string, number | null>;
      ctx.publish(out);
    }, STEADY_MS);
    return () => clearTimeout(timer);
  });
}
