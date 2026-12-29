import { resolveBeat, resolveItems } from "@explore/engine";
import { beatsLength, stepOf, timeBeats, type Beat, type BeatVerb, type Stage, type TimedBeat, type ValueDef } from "@explore/protocol";
import { BeatDom, type Effect } from "./beatsDom.ts";
import type { WorkspaceRuntime } from "./runtime.svelte.ts";

/**
 * Plays a step's beats: the first time a step opens its picture builds in the
 * order the beats give; otherwise (going back, reopening, a preview) it shows
 * where they end. Count and move run lesson values, so everything that follows
 * the value (readouts, live fields, a dot on a curve) moves with it; the rest
 * is the page's (beatsDom). Anything the learner does ends the script at once.
 */

/** A count or move: a value travelling from `from` to where the step sets it. */
interface Run {
  name: string;
  from: number;
  to: number;
  start: number;
  ms: number;
  linear: boolean;
}

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Reduced motion: what beats bring in fades in quickly, all together. */
const QUICK_MS = 220;

export class BeatPlayer {
  /** True while a script plays. */
  running = $state(false);
  /** Values a count or move is running right now; their readouts mark it. */
  counting: string[] = $state.raw([]);
  readonly dom = new BeatDom();
  /** Stretches every beat's time, to look at one frame by frame (filmstrips); 1 is real time. */
  slow = 1;
  /** Seconds the current step's script runs, at real time. */
  length = 0;
  private effects: Effect[] = [];
  private runs: Run[] = [];
  private started = new Set<Effect>();
  private ended = new Set<Effect>();
  private frame = 0;
  private end = 0;

  constructor(private readonly rt: WorkspaceRuntime) {}

  /** The key the stage's visual carries, so this window's beat styles reach only it. */
  get key(): string {
    return this.dom.key;
  }

  /**
   * A step opened on `stage` (as its changes leave it). Plays its beats, or shows where they end.
   * Called while the step is being built, before anything is drawn, so nothing flashes.
   */
  open(beats: readonly Beat[] | undefined, stage: Stage, play: boolean, fresh: readonly string[] = []): void {
    this.stop();
    this.length = 0;
    if (!beats?.length || typeof document === "undefined") return;
    const quick = reduced();
    const timed = timeBeats(beats, stage.values);
    this.length = beatsLength(timed);
    const t0 = document.timeline.currentTime as number;
    const added = new Set(fresh);
    this.effects = [];
    this.runs = [];
    for (const b of timed) this.place(b, stage, t0, quick, added);
    if (!play) return this.settle();
    if (quick) this.runs = [];
    this.end = t0 + (quick ? QUICK_MS + 60 : beatsLength(timed) * 1000 * this.slow);
    this.dom.holdBack(this.effects);
    this.dom.keep([]);
    // Values start where their count starts, before the first frame is drawn.
    this.showValues(t0);
    this.running = true;
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Jumps to where the beats end: every part shown, values where the step sets them. */
  finish(): void {
    if (!this.running) return;
    this.running = false;
    this.counting = [];
    this.settle();
    if (this.runs.length) this.setValues(Object.fromEntries(this.runs.map((r) => [r.name, r.to])));
  }

  /** The end picture's styles: nothing held back, what lasts (glows, flows) on. */
  private settle(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.dom.clear();
    this.dom.keep(this.effects);
    this.started.clear();
    this.ended.clear();
  }

  /** The step is going: nothing of its beats stays, and its values are left to the next step. */
  stop(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.running = false;
    this.counting = [];
    this.dom.clear({ keepLasting: false });
    this.effects = [];
    this.runs = [];
    this.started.clear();
    this.ended.clear();
  }

  private place(b: TimedBeat, stage: Stage, t0: number, quick: boolean, fresh: Set<string>): void {
    const r = resolveBeat(b, stage, this.rt.registry);
    const start = t0 + (quick ? 40 : b.start * 1000 * this.slow);
    const ms = quick ? QUICK_MS : b.dur * 1000 * this.slow;
    if (r.kind === "value") {
      const def = stage.values[r.name]!;
      this.runs.push({ name: r.name, from: b.from ?? def.min, to: def.value, start, ms, linear: b.do === "move" && def.play !== undefined && b.for === undefined });
      return;
    }
    if (r.kind !== "item" && r.kind !== "part") return;
    // A part that can't do what's asked simply appears; count or move on a part does too.
    const verb: BeatVerb = r.verbs.includes(b.do) ? b.do : "appear";
    const whole = r.kind === "item";
    const selector = whole ? `[data-item="${css(r.item.id)}"]` : `[data-item="${css(r.item.id)}"] [data-part~="${css(r.part)}"]`;
    // Reduced motion keeps only what changes the end picture: things come in with a quick fade.
    const shown: Effect["verb"] = quick && (verb === "appear" || verb === "draw") ? "fade" : verb;
    this.effects.push({ selector, verb: shown, whole, start, ms });
    // A component new to this step drawn in by a beat draws itself in then, in its own way.
    if (whole && (verb === "appear" || verb === "draw") && fresh.has(r.item.id)) this.rt.enterDelays.set(r.item.id, Math.round(start - t0));
  }

  private tick = (): void => {
    const now = document.timeline.currentTime as number;
    const root = document.querySelector(`[data-beats="${this.key}"]`) ?? document;
    let changed = false;
    for (const e of this.effects) {
      if (now < e.start) continue;
      if (this.ended.has(e)) {
        this.dom.release(e, root);
        continue;
      }
      if (!this.started.has(e)) {
        this.started.add(e);
        changed = true;
      }
      this.dom.play(e, root, now);
      if (now >= e.start + e.ms) {
        this.ended.add(e);
        this.dom.settle(e);
      }
    }
    if (changed) this.dom.keep([...this.started]);
    this.showValues(now);
    if (now >= this.end) return this.finish();
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Each value a count or move runs, as it is at `now`: the latest run that has started, else where the first starts. */
  private showValues(now: number): void {
    if (!this.runs.length) return;
    const values: Record<string, number> = {};
    const moving: string[] = [];
    for (const name of new Set(this.runs.map((r) => r.name))) {
      const own = this.runs.filter((r) => r.name === name);
      const run = own.findLast((r) => r.start <= now) ?? own[0]!;
      const p = Math.max(0, Math.min(1, (now - run.start) / run.ms));
      if (p > 0 && p < 1) moving.push(name);
      const v = run.from + (run.to - run.from) * (run.linear ? p : name in this.rt.model.values && stepOf(this.rt.model.values[name]!) ? easeOut(p) : easeInOut(p));
      values[name] = onStep(this.rt.model.values[name], v);
    }
    if (moving.join() !== this.counting.join()) this.counting = moving;
    this.setValues(values);
  }

  private setValues(values: Record<string, number>): void {
    const rt = this.rt;
    if (Object.entries(values).every(([n, v]) => rt.current[n] === v)) return;
    rt.current = { ...rt.current, ...values };
    rt.stage = { ...rt.stage, items: resolveItems(rt.stage.items, rt.scope, rt.model, rt.registry) };
  }
}

/** A running value lands only where its control could, like any moving value (motion.ts). */
function onStep(def: ValueDef | undefined, v: number): number {
  const step = def && stepOf(def);
  if (!def || !step) return v;
  return Number((def.min + Math.round((v - def.min) / step) * step).toFixed(10));
}

const css = (s: string) => s.replace(/["\\]/g, "\\$&");
