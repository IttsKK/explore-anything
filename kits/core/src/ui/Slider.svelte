<script lang="ts">
  import { holdGrab } from "../drag.ts";
  import { clamp, fmt, round } from "../format.ts";
  import Lock from "./Lock.svelte";

  interface Props {
    /** Variable name, rendered in math italics (or as plain text / hidden, see labelStyle). */
    label: string;
    /**
     * "math" for a variable name, "text" for a word, "none" to show nothing (still the accessible name).
     * By default, short names like "a" or "v₀" are math and anything with words is text.
     */
    labelStyle?: "math" | "text" | "none";
    /** Shown after the value, e.g. "m/s". */
    unit?: string;
    /** False for a guess the learner hasn't made yet: hollow thumb, "?" for the value. */
    placed?: boolean;
    value: number;
    min: number;
    max: number;
    step?: number;
    digits?: number;
    /** `settled` is true when the gesture ends. */
    onchange: (value: number, settled: boolean) => void;
    disabled?: boolean;
    /** Fixed this step: the thumb wears a lock and doesn't move. */
    held?: boolean;
    /** The value as it should read, e.g. "$4.50"; replaces the number and unit. */
    text?: string;
    /** Room kept for the value, so the track doesn't shift as it changes, e.g. "6ch". */
    valueWidth?: string;
  }
  let { label, labelStyle: style, unit, placed = true, value, min, max, step = 0.01, digits: fixed, onchange, disabled: off = false, held = false, text, valueWidth }: Props = $props();
  const disabled = $derived(off || held);
  /** Show as many decimals as the step has: 0.1 → "2.5", 1 → "3". */
  const digits = $derived(fixed ?? Math.min(3, Math.max(0, -Math.floor(Math.log10(step) + 1e-9))));

  const labelStyle = $derived(style ?? (label.length <= 3 && !label.includes(" ") && !/^\p{L}{3}$/u.test(label) ? "math" : "text"));
  let track: HTMLDivElement;
  let active = $state(false);
  /**
   * Where the pointer is while dragging, before snapping: the thumb follows the hand even when
   * the value moves in whole steps (people, cups), then settles onto the step it lands on.
   */
  let raw = $state<number | undefined>();
  /** Few enough positions that snapping would show: the thumb eases onto each one. */
  const stepped = $derived((max - min) / step <= 40);
  const pct = $derived(((clamp(active && raw !== undefined ? raw : value, min, max) - min) / (max - min || 1)) * 100);
  /** The thumb's radius: it stays wholly on the track, so at either end it never crowds the label or the number. */
  const THUMB_R = 10;
  const along = $derived(`calc(${THUMB_R}px + (100% - ${2 * THUMB_R}px) * ${pct / 100})`);

  const snap = (n: number) => clamp(round(n, step, min), min, max);
  function at(e: PointerEvent): number {
    const r = track.getBoundingClientRect();
    // The thumb's centre travels between its radius from each end (see `along`).
    const span = Math.max(1, r.width - 2 * THUMB_R);
    raw = clamp(min + ((e.clientX - r.left - THUMB_R) / span) * (max - min), min, max);
    return snap(raw);
  }
  function down(e: PointerEvent) {
    if (disabled || e.button > 0) return;
    e.preventDefault(); // no text selection, no native drag
    track.focus({ preventScroll: true });
    try {
      track.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-released pointers can't be captured; dragging still works.
    }
    active = true;
    holdGrab(true);
    onchange(at(e), false);
  }
  function move(e: PointerEvent) {
    if (active) onchange(at(e), false);
  }
  function up(e: PointerEvent) {
    if (!active) return;
    const v = at(e);
    active = false;
    raw = undefined;
    holdGrab(false);
    onchange(v, true);
  }
  function key(e: KeyboardEvent) {
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!dir || disabled) return;
    e.preventDefault();
    onchange(snap(value + dir * step * (e.shiftKey ? 10 : 1)), true);
  }
</script>

<div class="slider" class:disabled={off} class:held>
  {#if labelStyle !== "none"}<span class="label" class:math={labelStyle === "math"} class:text={labelStyle === "text"}>{label}</span>{/if}
  <div
    class="track exa-hit"
    class:active
    class:stepped
    class:unplaced={!placed}
    bind:this={track}
    role="slider"
    tabindex={disabled ? -1 : 0}
    aria-label={label}
    aria-valuemin={min}
    aria-valuemax={max}
    aria-valuenow={value}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    onlostpointercapture={up}
    onkeydown={key}
  >
    <div class="line"></div>
    <div class="fill" style:width={along}></div>
    <div class="thumb" style:left={along}>{#if held}<Lock size={10} />{/if}</div>
  </div>
  <span class="num value" style:min-width={valueWidth}>{#if text !== undefined && placed}{text}{:else}{placed ? fmt(value, digits) : "?"}{#if unit && placed}<span class="unit">{unit}</span>{/if}{/if}</span>
</div>

<style>
  .slider { display: flex; align-items: center; gap: 12px; min-width: 200px; }
  .label { font-size: 17px; min-width: 10px; }
  .label.text { font-size: 13px; font-weight: 500; color: var(--exa-muted); white-space: nowrap; }
  /*
   * A generous hit area around a chunky, rounded track. A panel short on room may make it
   * shorter (--exa-slider-h): the line and thumb stay centred, and .exa-hit keeps the press area.
   */
  .track { --h: var(--exa-slider-h, 28px); position: relative; flex: 1; height: var(--h); cursor: pointer; touch-action: none; border-radius: 14px; }
  .line { position: absolute; left: 0; right: 0; top: calc(var(--h) / 2 - 3px); height: 6px; border-radius: 3px; background: var(--exa-grid); }
  .fill { position: absolute; left: 0; top: calc(var(--h) / 2 - 3px); height: 6px; border-radius: 3px; background: var(--exa-accent); }
  .thumb {
    position: absolute; top: calc(var(--h) / 2 - 10px); width: 20px; height: 20px; margin-left: -10px; border-radius: 50%; box-sizing: border-box;
    background: var(--exa-raised); border: 2px solid var(--exa-accent); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
    transition: transform 0.18s var(--exa-spring), box-shadow 0.18s;
  }
  .slider:not(.disabled) .track:hover .thumb { transform: scale(1.06); }
  .active .thumb { transform: scale(1.14); box-shadow: 0 0 0 6px var(--exa-accent-soft), 0 1px 3px rgba(0, 0, 0, 0.18); }
  /* Stepped values: off the pointer, the thumb eases onto its step instead of jumping. */
  .stepped:not(.active) .thumb { transition: left 0.16s var(--exa-ease-out), transform 0.18s var(--exa-spring), box-shadow 0.18s; }
  .stepped:not(.active) .fill { transition: width 0.16s var(--exa-ease-out); }
  .track:focus-visible { outline: none; }
  .track:focus-visible .thumb { box-shadow: 0 0 0 4px var(--exa-accent-soft), 0 0 0 6px var(--exa-accent); }
  .value { font-size: 14px; font-weight: 600; min-width: 44px; text-align: right; color: var(--exa-text); white-space: nowrap; }
  .unit { margin-left: 3px; font-family: var(--exa-f-ui); font-size: 12px; font-weight: 500; color: var(--exa-muted); }
  .unplaced .fill { background: transparent; }
  .unplaced .thumb { border-style: dashed; box-shadow: none; }
  .disabled { opacity: 0.5; }
  .disabled .track, .held .track { cursor: default; }
  .held .fill { background: var(--exa-faint); }
  .held .thumb { display: grid; place-items: center; width: 22px; height: 22px; top: calc(var(--h) / 2 - 11px); margin-left: -11px; border-color: var(--exa-faint); color: var(--exa-muted); box-shadow: none; }
</style>
