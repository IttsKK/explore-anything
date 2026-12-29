import type { BeatVerb } from "@explore/protocol";

/** What a drawn line (a curve, a vector, a polygon) can do in a beat, and a mark (a point, a shaded area). */
export const LINE: readonly BeatVerb[] = ["appear", "draw", "highlight"];
export const MARK: readonly BeatVerb[] = ["appear", "highlight"];
