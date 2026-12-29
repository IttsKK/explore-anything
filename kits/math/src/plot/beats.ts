import type { BeatParts, BeatVerb } from "@explore/protocol";
import { LINE, MARK } from "../shared/beats.ts";

interface Lists {
  functions?: unknown[];
  points?: { id: string }[];
  tangents?: unknown[];
  guides?: unknown[];
  segments?: unknown[];
  areas?: unknown[];
  curves?: unknown[];
  data?: unknown[];
  notes?: unknown[];
}

/** A plot's parts for beats: things in lists by their place (fn0 is the first function), points by id. */
export const plotBeats: BeatParts = {
  describe: "fn0, fn1… (functions, by index), curve0…, tangent0…, guide0…, segment0…: appear, draw, highlight. Points by id, area0…, data0…, note0…: appear, highlight",
  parts: (s) => {
    const st = s as Lists;
    const out: Record<string, readonly BeatVerb[]> = {};
    const each = (list: unknown[] | undefined, name: string, verbs: readonly BeatVerb[]) => list?.forEach((_, i) => (out[`${name}${i}`] = verbs));
    each(st.functions, "fn", LINE);
    each(st.curves, "curve", LINE);
    each(st.tangents, "tangent", LINE);
    each(st.guides, "guide", LINE);
    each(st.segments, "segment", LINE);
    each(st.areas, "area", MARK);
    each(st.data, "data", MARK);
    each(st.notes, "note", MARK);
    for (const p of st.points ?? []) out[p.id] = MARK;
    return out;
  },
};
