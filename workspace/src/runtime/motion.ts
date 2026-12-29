import { formatNumber, resolveItems } from "@explore/engine";
import { LONGEST_PLAY_MS, playSeconds, stepOf, type ValueDef } from "@explore/protocol";
import { applyValues, begin, settle } from "./learner.ts";
import type { WorkspaceRuntime } from "./runtime.svelte.ts";

/**
 * Values that change on their own: a glide when the lesson moves them (a goal
 * settling, an answer shown on the visual) so the picture travels rather than
 * jumps, and play, where a value runs over time and drives a simulation.
 */

const GLIDE_MS = 520;
/** A scene the agent wrote gets each whole number itself: it may print it or start a run from it, so it moves there in its own way. */
export const LIVE = "scene.live";
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const now = () => performance.now();
const easeOut = (t: number) => 1 - (1 - t) ** 3;

interface Track {
  from: number;
  to: number;
  ms: number;
  /** Played values move at their own steady speed; others ease in. */
  linear: boolean;
}

/**
 * A moving value lands only where its slider could: whole people stay whole
 * while they play or glide, and the picture steps rather than smears.
 */
function onStep(def: ValueDef, v: number): number {
  const step = stepOf(def);
  if (!step) return v;
  const snapped = def.min + Math.round((v - def.min) / step) * step;
  return Number(snapped.toFixed(10));
}

/** Shows values without redrawing what isn't driven by them. */
function show(rt: WorkspaceRuntime, values: Record<string, number>): void {
  rt.current = { ...rt.current, ...values };
  rt.stage = { ...rt.stage, items: resolveItems(rt.stage.items, rt.scope, rt.model, rt.registry) };
}

/** Moves values to `target` smoothly. Played values travel at their play speed, so a motion plays out as it would. */
export function glide(rt: WorkspaceRuntime, to: Record<string, number>, done?: () => void): void {
  // A measured number is the component's to say: carried along, it would be put back as it was before the move.
  const target = Object.fromEntries(Object.entries(to).filter(([name]) => !rt.model.values[name]?.measured));
  // A reveal or a snap starts from the step's finished picture, never from mid-beat.
  rt.beats.finish();
  stopMotion(rt);
  const tracks = new Map<string, Track>();
  for (const [name, to] of Object.entries(target)) {
    const def = rt.model.values[name];
    const from = rt.current[name];
    if (!def || from === undefined || from === to) continue;
    const linear = def.play !== undefined;
    const ms = linear ? Math.min(LONGEST_PLAY_MS, (Math.abs(to - from) / (def.max - def.min)) * playSeconds(def) * 1000) : GLIDE_MS;
    tracks.set(name, { from, to, ms: !linear && stepOf(def) && rt.stage.items.some((i) => i.kind === LIVE) ? 0 : Math.max(ms, 1), linear });
  }
  if (!tracks.size || reduced()) {
    show(rt, target);
    remeasure(rt);
    done?.();
    return;
  }
  const start = now();
  const frame = () => {
    const t = now() - start;
    let running = false;
    const values: Record<string, number> = {};
    for (const [name, k] of tracks) {
      const p = k.ms ? Math.min(1, t / k.ms) : 1;
      if (p < 1) running = true;
      values[name] = p === 1 ? k.to : onStep(rt.model.values[name]!, k.from + (k.to - k.from) * (k.linear ? p : easeOut(p)));
    }
    show(rt, running ? values : target);
    if (running) rt.motion = requestAnimationFrame(frame);
    else {
      rt.motion = undefined;
      remeasure(rt);
      done?.();
    }
  };
  rt.motion = requestAnimationFrame(frame);
}

/**
 * What components publish mid-glide is held back (learner.ts, publish). One that had reached its
 * last value by then says nothing more, so take what each said last, once the final frame is drawn.
 */
function remeasure(rt: WorkspaceRuntime): void {
  setTimeout(() => {
    if (rt.motion !== undefined) return;
    for (const id of new Set(rt.stage.bindings.map((b) => b.from.component))) {
      const last = rt.values.of(id);
      if (Object.keys(last).length) rt.publish(id, last);
    }
  }, 80);
}

/** Starts or pauses a value's play button. */
export function togglePlay(rt: WorkspaceRuntime, name: string): void {
  if (rt.playing === name) pause(rt);
  else play(rt, name);
}

/** Runs a value from where it is to its max (looping, if it loops). At the end, it starts over from min. */
export function play(rt: WorkspaceRuntime, name: string): void {
  const def = rt.model.values[name];
  if (!def?.play) return;
  rt.beats.finish();
  stopMotion(rt);
  begin(rt);
  // Pressing Play is the learner's move: earlier feedback gives way, as it does to a drag.
  rt.touched = true;
  const rate = (def.max - def.min) / playSeconds(def) / 1000;
  if ((rt.current[name] ?? def.min) >= def.max) show(rt, { [name]: def.min });
  rt.playing = name;
  let last = now();
  // Where the run really is; what's shown is that, on the slider's steps.
  let at = rt.current[name] ?? def.min;
  const frame = () => {
    const t = now();
    let v = at + (t - last) * rate;
    last = t;
    const ended = v >= def.max && !def.play!.loop;
    if (v > def.max) v = def.play!.loop ? def.min + ((v - def.min) % (def.max - def.min)) : def.max;
    at = v;
    const shown = onStep(def, v);
    if (shown !== rt.current[name]) applyValues(rt, { [name]: shown }, rt.stage.items, { run: true });
    // Meeting the step's goal doesn't stop a run (see checkGoal); its end does.
    if (rt.playing !== name) return;
    if (ended) return pause(rt);
    rt.motion = requestAnimationFrame(frame);
  };
  rt.motion = requestAnimationFrame(frame);
}

/** Stops a playing value where it is, recorded like any other change the learner makes. */
export function pause(rt: WorkspaceRuntime): void {
  const name = rt.playing;
  stopMotion(rt);
  if (!name) return;
  const def = rt.model.values[name]!;
  settle(rt, name, `Played ${def.label ?? name} to ${formatNumber(rt.current[name]!, def.format)}.`);
}

/** The learner takes hold of a value: a glide gives way, and so does that value's play. */
export function interrupt(rt: WorkspaceRuntime, name?: string): void {
  if (rt.playing !== undefined) {
    if (name === rt.playing) pause(rt);
    return;
  }
  // A glide gives way; an ease carries on, so a drag across several steps keeps travelling.
  if (rt.motion !== undefined) cancelAnimationFrame(rt.motion);
  rt.motion = undefined;
}

/** Stops whatever is moving, without recording anything (the step changed, or the lesson took over). */
export function stopMotion(rt: WorkspaceRuntime): void {
  if (rt.motion !== undefined) cancelAnimationFrame(rt.motion);
  rt.motion = undefined;
  rt.playing = undefined;
  settleEase(rt);
}

const EASE_MS = 200;
interface Ease {
  name: string;
  /** Where the picture is drawn now, and where it's heading. */
  at: number;
  to: number;
  frame: number;
}
const eases = new WeakMap<WorkspaceRuntime, Ease>();

/** The value whose picture is still easing onto its step, if any: its components' moves aren't the learner's. */
export const easing = (rt: WorkspaceRuntime): string | undefined => eases.get(rt)?.name;

/**
 * A value that moves in whole steps (people, cups) has already landed on its new
 * step; its picture eases there from where it was drawn, so it travels rather than
 * jumps. Only what's drawn moves: readouts, text and goals use the value itself, and a
 * component that only takes whole numbers waits for the last frame. A live scene has the
 * new number from the start.
 */
export function easeTo(rt: WorkspaceRuntime, name: string, from: number, to: number): void {
  const running = eases.get(rt);
  if (running && running.name !== name) settleEase(rt);
  const start = running?.name === name ? running.at : from;
  if (running?.name === name) cancelAnimationFrame(running.frame);
  if (reduced() || start === to || rt.stage.items.every((i) => i.kind === LIVE)) return void eases.delete(rt);
  const began = now();
  const ease: Ease = { name, at: start, to, frame: 0 };
  const draw = (at: number) => {
    ease.at = at;
    const scope = rt.model.evaluate({ ...rt.current, [name]: at });
    const landed = resolveItems(rt.stage.items, rt.scope, rt.model, rt.registry);
    rt.stage = { ...rt.stage, items: resolveItems(rt.stage.items, scope, rt.model, rt.registry).map((item, i) => (item.kind === LIVE ? landed[i]! : item)) };
  };
  const frame = () => {
    const p = Math.min(1, (now() - began) / EASE_MS);
    if (p >= 1) return settleEase(rt);
    draw(start + (to - start) * easeOut(p));
    ease.frame = requestAnimationFrame(frame);
  };
  eases.set(rt, ease);
  // Back where it was drawn before the next paint, so it never flashes the new step first.
  draw(start);
  ease.frame = requestAnimationFrame(frame);
}

/** Ends an ease at once: the picture shows the value as it is. */
export function settleEase(rt: WorkspaceRuntime): void {
  const ease = eases.get(rt);
  if (!ease) return;
  cancelAnimationFrame(ease.frame);
  eases.delete(rt);
  rt.stage = { ...rt.stage, items: resolveItems(rt.stage.items, rt.scope, rt.model, rt.registry) };
}
