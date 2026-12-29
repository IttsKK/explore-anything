<script lang="ts">
  import { clamp, round } from "../format.ts";
  import Lock from "./Lock.svelte";

  /** A whole count, one step at a time: − and + either side of the number. */
  interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    /** The value as it should read, e.g. "4 people". */
    text?: string;
    /** Room kept for the value, so the buttons don't shift as it changes, e.g. "6ch". */
    valueWidth?: string;
    onchange: (value: number) => void;
    disabled?: boolean;
    /** Fixed this step: a lock by the number, no buttons to press. */
    held?: boolean;
  }
  let { label, value, min, max, step = 1, text, valueWidth, onchange, disabled: off = false, held = false }: Props = $props();
  const disabled = $derived(off || held);
  const go = (d: number) => {
    const next = clamp(round(value + d * step, step, min), min, max);
    if (next !== value && !disabled) onchange(next);
  };
</script>

<div class="stepper" role="group" aria-label={label}>
  <button class="exa-hit" aria-label="Fewer {label}" disabled={disabled || value <= min} onclick={() => go(-1)}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8" /></svg>
  </button>
  <span class="num value" style:min-width={valueWidth} aria-live="polite">
    {#if held}<Lock />{/if}{#key value}<span class="digits">{text ?? value}</span>{/key}
  </span>
  <button class="exa-hit" aria-label="More {label}" disabled={disabled || value >= max} onclick={() => go(1)}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8M8 4v8" /></svg>
  </button>
</div>

<style>
  .stepper { display: inline-flex; align-items: center; gap: 8px; }
  button {
    display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; cursor: pointer;
    background: var(--exa-raised); color: var(--exa-accent); box-shadow: 0 0 0 1.5px var(--exa-grid), 0 1px 2px color-mix(in srgb, var(--exa-ink) 10%, transparent);
    transition: transform 0.15s var(--exa-spring), box-shadow 0.15s, color 0.2s;
  }
  button:hover:not(:disabled) { transform: scale(1.06); }
  button:active:not(:disabled) { transform: scale(0.92); }
  button:disabled { color: var(--exa-faint); cursor: default; box-shadow: 0 0 0 1.5px var(--exa-grid); }
  button:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--exa-accent-soft), 0 0 0 5px var(--exa-accent); }
  svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
  .value { display: inline-flex; align-items: center; justify-content: center; gap: 5px; text-align: center; font-size: 14px; font-weight: 600; color: var(--exa-text); white-space: nowrap; }
  /* A new count lands, the way a new item does on the visual. */
  .digits { display: inline-block; animation: tick 0.32s var(--exa-spring); }
  @keyframes tick { from { transform: translateY(-5px) scale(0.85); opacity: 0.3; } }
  @media (prefers-reduced-motion: reduce) { .digits { animation: none; } button { transition: none; } }
</style>
