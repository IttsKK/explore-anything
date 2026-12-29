import { z } from "zod";
import { LONGEST_PLAY_MS, playSeconds } from "./scope.ts";

/**
 * Beats: a short script a step plays when it opens, so its picture builds in
 * the order the words explain it (show the boiler, draw the pipe, water flows,
 * count up to 63 °C). Beats only say *when* the learner sees each part; what
 * the parts are and how values relate stays in the step's changes. Going back
 * to a step shows its finished picture; Replay plays it again.
 */
export const BEAT_VERBS = ["appear", "draw", "flow", "highlight", "count", "move"] as const;
export type BeatVerb = (typeof BEAT_VERBS)[number];

/** Verbs that run a lesson value rather than a part of the picture. */
export const VALUE_VERBS: readonly BeatVerb[] = ["count", "move"];

/** What any whole component can do, whatever its kit: it fades in, or a ring marks it. */
export const ITEM_VERBS: readonly BeatVerb[] = ["appear", "draw", "highlight"];

export const Beat = z.object({
  do: z
    .enum(BEAT_VERBS)
    .describe("appear: fades in. draw: its lines draw along. flow: dots run along it. highlight: glows. count: a value climbs from 'from' to where the step sets it. move: the same, for a motion (real time if the value plays)"),
  target: z.string().min(1).max(60).describe("A component id, one of its parts ('chart.pump', or 'pump' if unique), or a lesson value for count and move"),
  with: z.boolean().optional().describe("Start together with the beat before, instead of after it"),
  at: z.number().min(0).max(12).optional().describe("Start this many seconds after the step opens"),
  for: z.number().min(0.1).max(6).optional().describe("Seconds it takes; each verb has a sensible default"),
  from: z.number().optional().describe("count and move: where the value starts (default: its min)"),
});
export type Beat = z.infer<typeof Beat>;

export const Beats = z.array(Beat).min(1).max(16);

/** A beat placed in time, in seconds from the step opening. */
export interface TimedBeat extends Beat {
  index: number;
  start: number;
  dur: number;
}

/** Seconds each verb takes unless the beat says. */
export const BEAT_SECONDS: Record<BeatVerb, number> = { appear: 0.5, draw: 0.9, flow: 0.6, highlight: 0.8, count: 1.2, move: 1.2 };
/** The first beat waits this long, so the step's words land first. */
export const BEAT_LEAD = 0.3;
/** A breath between beats that follow one another. */
export const BEAT_GAP = 0.1;
/** A script longer than this drags; the window still plays it. */
export const BEATS_LONGEST = 6;

interface ValueInfo {
  min: number;
  max: number;
  value: number;
  play?: { seconds?: number };
}

/**
 * A move of a value that plays runs in real time, at its play speed (capped like
 * any play); everything else takes its verb's default.
 */
export function beatSeconds(beat: Beat, values: Record<string, ValueInfo> = {}): number {
  if (beat.for !== undefined) return beat.for;
  const def = values[beat.target];
  if (beat.do === "move" && def?.play && def.max > def.min) {
    const from = beat.from ?? def.min;
    const s = (Math.abs(def.value - from) / (def.max - def.min)) * playSeconds(def);
    return Math.max(0.2, Math.min(LONGEST_PLAY_MS / 1000, s));
  }
  return BEAT_SECONDS[beat.do];
}

/** When each beat starts and how long it runs: one after another unless `with` or `at` says otherwise. */
export function timeBeats(beats: readonly Beat[], values: Record<string, ValueInfo> = {}): TimedBeat[] {
  let prevStart = BEAT_LEAD;
  let prevEnd = BEAT_LEAD - BEAT_GAP;
  return beats.map((b, index) => {
    const dur = beatSeconds(b, values);
    const start = b.at ?? (b.with && index > 0 ? prevStart : prevEnd + BEAT_GAP);
    prevStart = start;
    prevEnd = Math.max(prevEnd, start + dur);
    return { ...b, index, start, dur };
  });
}

/** Seconds from the step opening until the last beat ends. */
export const beatsLength = (timed: readonly TimedBeat[]): number => timed.reduce((t, b) => Math.max(t, b.start + b.dur), 0);

/** Splits "item.part" into its two halves; a bare name has no item. */
export function splitTarget(target: string): { item?: string; part: string } {
  const dot = target.indexOf(".");
  return dot < 0 ? { part: target } : { item: target.slice(0, dot), part: target.slice(dot + 1) };
}
