import type { BeatParts, BeatVerb } from "@explore/protocol";

const SHOW: readonly BeatVerb[] = ["appear", "highlight"];
const LIGHT: readonly BeatVerb[] = ["appear", "draw", "highlight"];

/** The side view's parts for beats: each subject, the light from it, the lens and the focus mark. */
export const opticsBeats: BeatParts = {
  describe: "Subjects by id; '<subject>-light' (its cone of rays): appear, draw, highlight. 'lens', 'focus': appear, highlight",
  parts: (s) => {
    const subjects = (s as { subjects?: { id: string }[] }).subjects ?? [];
    return { lens: SHOW, focus: SHOW, ...Object.fromEntries(subjects.flatMap((x) => [[x.id, SHOW], [`${x.id}-light`, LIGHT]])) };
  },
};

/** The part a word belongs to: a subject's name ("s:<id>") or the focus distance. */
export const wordPart = (id: string): string | undefined => (id.startsWith("s:") ? id.slice(2) : id === "focus" ? "focus" : undefined);
