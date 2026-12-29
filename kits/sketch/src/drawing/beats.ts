import type { BeatParts, BeatVerb } from "@explore/protocol";

const OUTLINE: readonly BeatVerb[] = ["appear", "draw", "highlight"];
const LINE: readonly BeatVerb[] = ["appear", "draw", "flow", "highlight"];
const WORDS: readonly BeatVerb[] = ["appear", "highlight"];

interface Piece {
  id?: string;
  kind: string;
  children?: Piece[];
  reaches?: { id?: string }[];
  gates?: { id?: string }[];
}

/** Any shape with an id, at any depth; a group brings its children with it. */
export const drawingBeats: BeatParts = {
  describe: "Any shape by its id, a group with everything in it: appear, draw (outlines draw along), highlight. Lines, arrows and paths also flow (dots run along, e.g. water in a pipe)",
  parts: (s) => {
    const out: Record<string, readonly BeatVerb[]> = {};
    const walk = (list: Piece[] | undefined) => {
      for (const p of list ?? []) {
        if (p.id) out[p.id] = p.kind === "text" ? WORDS : p.kind === "line" || p.kind === "arrow" || p.kind === "path" ? LINE : OUTLINE;
        // A section's reaches and gates are parts of their own.
        for (const part of [...(p.reaches ?? []), ...(p.gates ?? [])]) if (part.id) out[part.id] = OUTLINE;
        walk(p.children);
      }
    };
    walk((s as { shapes?: Piece[] }).shapes);
    return out;
  },
};
