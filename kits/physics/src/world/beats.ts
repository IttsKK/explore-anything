import type { BeatParts, BeatVerb } from "@explore/protocol";
import { ARROWS } from "./fields.ts";

const SHOW: readonly BeatVerb[] = ["appear", "draw", "highlight"];

interface Lists {
  bodies?: { id: string; arrows?: readonly string[] }[];
  surfaces?: { id: string }[];
  attractors?: { id: string }[];
  graph?: unknown;
}

/** A world's parts for beats: bodies (with their label, trail and path), their arrows, surfaces, planets, the graph. */
export const worldBeats: BeatParts = {
  describe: "Bodies, surfaces and attractors by id; a body's arrows as '<body>-<arrow>' (ball-velocity); 'graph': appear, draw, highlight",
  parts: (s) => {
    const st = s as Lists;
    const out: Record<string, readonly BeatVerb[]> = {};
    for (const b of st.bodies ?? []) {
      out[b.id] = SHOW;
      for (const a of b.arrows ?? ARROWS) out[`${b.id}-${a}`] = SHOW;
    }
    for (const x of [...(st.surfaces ?? []), ...(st.attractors ?? [])]) out[x.id] = SHOW;
    if (st.graph) out.graph = SHOW;
    return out;
  },
};

/** The part a label belongs to, from its id ("body:ball", "arrow:ball:weight", "surface:ramp", "planet:earth"). */
export function labelPart(id: string): string | undefined {
  const [kind, a, b] = id.split(":");
  if (kind === "arrow" && a && b) return `${a}-${b}`;
  return kind === "body" || kind === "surface" || kind === "planet" ? a : undefined;
}
