<script lang="ts">
  import Lock from "./Lock.svelte";

  /** Picks one of a few named options. The highlight slides to the one picked. `held`: fixed this step, a lock on the one picked. */
  interface Props {
    /** Option names, in order; the value is the index of the one picked. */
    options: string[];
    value: number;
    onchange: (index: number) => void;
    label?: string;
    disabled?: boolean;
    held?: boolean;
  }
  let { options, value, onchange, label, disabled = false, held = false }: Props = $props();
  const at = $derived(Math.max(0, Math.min(options.length - 1, Math.round(value))));
  let buttons: HTMLButtonElement[] = $state([]);

  function key(e: KeyboardEvent) {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir || disabled || held) return;
    e.preventDefault();
    const next = (at + dir + options.length) % options.length;
    onchange(next);
    buttons[next]?.focus();
  }
</script>

<div class="seg" role="radiogroup" aria-label={label} style="--n: {options.length}; --at: {at}" class:disabled class:held>
  <span class="pill" aria-hidden="true"></span>
  {#each options as o, i (i)}
    <button
      bind:this={buttons[i]}
      role="radio"
      aria-checked={i === at}
      tabindex={i === at ? 0 : -1}
      class="exa-hit"
      class:on={i === at}
      disabled={disabled || held}
      onclick={() => i !== at && onchange(i)}
      onkeydown={key}>{#if held && i === at}<Lock />{/if}<span class="text">{o}</span></button
    >
  {/each}
</div>

<style>
  .seg { position: relative; display: grid; grid-template-columns: repeat(var(--n), 1fr); padding: 3px; border-radius: 12px; background: var(--exa-grid); min-width: 0; }
  .pill {
    position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / var(--n)); border-radius: 9px;
    background: var(--exa-raised); box-shadow: 0 1px 3px color-mix(in srgb, var(--exa-ink) 16%, transparent);
    transform: translateX(calc(100% * var(--at))); transition: transform 0.34s var(--exa-spring);
  }
  button {
    position: relative; height: 28px; padding: 0 10px; border: 0; border-radius: 9px; background: none; cursor: pointer;
    font: 500 13px var(--exa-f-ui); color: var(--exa-muted); white-space: nowrap; min-width: 0;
    display: flex; align-items: center; justify-content: center;
    transition: color 0.25s var(--exa-ease);
  }
  /* The words shorten inside; the button itself doesn't clip, so its hit area (.exa-hit) reaches past it. */
  .text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  button:hover:not(.on):not(:disabled) { color: var(--exa-text); }
  button.on { color: var(--exa-accent); font-weight: 600; cursor: default; }
  button:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--exa-accent); }
  .disabled { opacity: 0.5; }
  /* Held: the others fade back; the one picked stays clear, under its lock. */
  .held button { cursor: default; }
  .held button:not(.on) { color: var(--exa-faint); }
  .held button.on { display: inline-flex; align-items: center; justify-content: center; gap: 5px; color: var(--exa-muted); }
  @media (prefers-reduced-motion: reduce) { .pill { transition: none; } }
</style>
