import { reducedMotion } from "@explore/kit-core";
import { warmUp } from "../model/quick.ts";
import type { Stage, StageEvents } from "../stage/stage.ts";

/** Brings up the 3D cube once its code has loaded. Returns how to take it down. */
export function mountStage(canvas: HTMLCanvasElement, events: StageEvents, ready: (stage: Stage) => void, dead: () => void): () => void {
  let gone = false;
  let made: Stage | undefined;
  void import("../stage/stage.ts").then(({ Stage }) => {
    if (gone) return;
    try { ready((made = new Stage(canvas, events, reducedMotion()))); } catch { dead(); }
  });
  // Ready before it's needed: the fast solver takes a second to wake.
  const warm = setTimeout(warmUp, 600);
  return () => { gone = true; clearTimeout(warm); made?.destroy(); };
}
