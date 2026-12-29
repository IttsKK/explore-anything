import { BEATS_LONGEST, LONGEST_PLAY_MS, beatsLength, playSeconds, stepOf, timeBeats, type LessonStep, type Overlay, type Stage } from "@explore/protocol";
import type { ScopeModel } from "./scope.ts";
import { setValues } from "./stage.ts";

/**
 * Reveal pace: what a step plays without the learner (its beats as it opens, an answer's
 * picture, a prediction's or estimate's reveal) must be slow enough to follow and to read
 * beside, and not so slow the learner waits. Beats build the picture in the order the
 * step's words explain it, so their length is weighed against those words; a reveal that
 * steps a value through rounds (a sort's sweeps, a tree's inserts) against the rounds.
 * The hard ceilings live beside: BEATS_LONGEST (beats.ts) and LONGEST_PLAY_MS (quality.ts).
 * Calibrated on the shipped examples (docs/examples, kits/*\/examples), which all pass.
 */

/** A careful reading speed for new ideas, in words a second (about 210 a minute). */
export const READ_WPS = 3.5;
/** Beats in sequence should run at least this share of the time the step's words take to read. */
const READ_SHARE = 0.2;
/** …but never need more than this (a long step's beats still fit the 2–5 s guide). */
const FLOOR_MOST = 3;
/** Beats may run this many times the words' reading time before the learner waits on them… */
const WAIT_SHARE = 1.5;
/** …and always at least this long, however few the words. */
const CEILING_LEAST = 3;
/** New things a script brings in, a second, that a learner can still follow one by one. */
const MOST_ARRIVALS = 3;
/** A paced value with at most this many positions is counted in rounds (inserts, sweeps, turns). */
const ROUND_POSITIONS = 60;
/** Rounds a second a reveal may show when the play limit has squeezed it from the lesson's own pace… */
const MOST_SQUEEZED_ROUNDS = 2;
const SQUEEZE = 1.5;
/** …and in any case, past which rounds blur into a count. */
const MOST_ROUNDS = 8;

/** The words a learner reads in a piece of step text: markup dropped, a live number one word. */
export function wordCount(text: string): number {
  return text.replace(/\{[^{}]*\}/g, " 0 ").replace(/[*_`#>]/g, " ").split(/\s+/).filter((w) => /\w/.test(w)).length;
}

/** Seconds it takes to read `words` at READ_WPS. */
export const readingSeconds = (words: number): number => words / READ_WPS;

/** Warnings on how fast a step's beats and reveals play. `stage` is the step's, after its changes. */
export function paceWarnings(step: LessonStep, stage: Stage, model: ScopeModel): string[] {
  return [...beatPace(step, stage), ...revealPace(step, stage, model)];
}

function beatPace(step: LessonStep, stage: Stage): string[] {
  if (!step.beats?.length) return [];
  const timed = timeBeats(step.beats, stage.values);
  const length = beatsLength(timed);
  const starts = [...new Set(timed.map((b) => Math.round(b.start * 20) / 20))].sort((a, b) => a - b);
  const words = wordCount(step.text);
  const read = readingSeconds(words);
  const out: string[] = [];
  const floor = Math.min(FLOOR_MOST, read * READ_SHARE);
  // One moment (a single beat, or all of them together) is an entrance, not a sequence.
  if (starts.length > 1 && length < floor) {
    out.push(`beats: they finish in ${length.toFixed(1)} s, but the step's ${words} words take about ${Math.round(read)} s to read, so the picture is built before the learner has read what it shows. Spread them along the words (a longer 'for', or 'at' for when the words reach each part), about ${floor.toFixed(1)} s or more in all.`);
  }
  const ceiling = Math.max(CEILING_LEAST, read * WAIT_SHARE);
  if (length > ceiling && length <= BEATS_LONGEST) {
    out.push(`beats: they run ${length.toFixed(1)} s for ${words} words (about ${Math.round(read)} s of reading), so the learner waits on the picture. Shorten them ('for', or 'with: true' to run parts together) to about ${ceiling.toFixed(1)} s.`);
  }
  if (starts.length >= 3) {
    const rate = (starts.length - 1) / (starts.at(-1)! - starts[0]! || 0.05);
    if (rate > MOST_ARRIVALS) out.push(`beats: ${starts.length} things arrive ${rate.toFixed(1)} a second, too quick to follow one by one. Give each at least ${(1 / MOST_ARRIVALS).toFixed(2)} s, or bring parts that belong together in at once ('with: true').`);
  }
  return out;
}

/** Each sequence the step plays on an answer: every option's picture, and the reveal (with the right answer's picture). */
function revealPace(step: LessonStep, stage: Stage, model: ScopeModel): string[] {
  const task = step.task;
  if (!task) return [];
  const plays: [string, Overlay[] | undefined][] = [];
  if (task.type === "choice" || task.type === "predict") task.options.forEach((o, i) => plays.push([`task.options[${i}].shows`, o.shows]));
  if (task.type === "predict" || task.type === "estimate") plays.push(["task.reveal", task.reveal]);
  return plays.flatMap(([where, overlays]) => roundsPace(overlays, stage, model, where));
}

/** A paced value stepping through rounds faster than a learner can follow each. */
function roundsPace(overlays: Overlay[] | undefined, stage: Stage, model: ScopeModel, where: string): string[] {
  const out: string[] = [];
  for (const o of overlays ?? []) {
    if (o.do !== "set") continue;
    let values: Record<string, number>;
    try {
      values = setValues(o.values, { model, scope: model.evaluate() });
    } catch {
      continue;
    }
    for (const [name, to] of Object.entries(values)) {
      const def = stage.values[name];
      const step = def && stepOf(def);
      if (!def?.play || def.play.seconds === undefined || !step || def.max <= def.min) continue;
      if ((def.max - def.min) / step > ROUND_POSITIONS) continue;
      const rounds = Math.round(Math.abs(model.clamp(name, to) - def.value) / step);
      if (rounds < 3) continue;
      const own = (Math.abs(model.clamp(name, to) - def.value) / (def.max - def.min)) * playSeconds(def);
      const run = Math.min(LONGEST_PLAY_MS / 1000, own);
      const rate = rounds / run;
      const squeezed = own / run > SQUEEZE;
      if ((squeezed && rate > MOST_SQUEEZED_ROUNDS) || rate > MOST_ROUNDS) {
        out.push(`${where}: playing ${name} through ${rounds} rounds takes ${run.toFixed(1)} s${squeezed ? ` (squeezed from ${own.toFixed(1)} s by the ${LONGEST_PLAY_MS / 1000} s limit)` : ""}, ${rate.toFixed(1)} a second: too fast to follow each one. Reveal one or two rounds and let the learner press play for the rest, or end the reveal on the round that makes the point.`);
      }
    }
  }
  return out;
}
