<script lang="ts">
  import Lock from "./Lock.svelte";

  /** A switch: on or off. `text` names the state beside it, e.g. "Friction on". `held`: fixed this step, a lock in the knob. */
  interface Props {
    label: string;
    checked: boolean;
    onchange: (checked: boolean) => void;
    text?: string;
    disabled?: boolean;
    held?: boolean;
  }
  let { label, checked, onchange, text, disabled = false, held = false }: Props = $props();
</script>

<button class="toggle exa-hit" role="switch" aria-checked={checked} aria-label={label} disabled={disabled || held} class:held onclick={() => onchange(!checked)}>
  <span class="track" class:on={checked}><span class="knob">{#if held}<Lock size={10} />{/if}</span></span>
  {#if text}<span class="state">{text}</span>{/if}
</button>

<style>
  .toggle { display: inline-flex; align-items: center; gap: 10px; padding: 3px 0; border: 0; background: none; cursor: pointer; }
  .toggle:disabled { opacity: 0.5; cursor: default; }
  .toggle.held { opacity: 1; }
  .held .track.on { background: var(--exa-faint); }
  .held .knob { display: grid; place-items: center; color: var(--exa-muted); }
  .track { position: relative; width: 40px; height: 24px; flex: none; border-radius: 12px; background: var(--exa-grid); transition: background 0.25s var(--exa-ease); }
  .track.on { background: var(--exa-accent); }
  .knob {
    position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--exa-raised);
    box-shadow: 0 1px 3px color-mix(in srgb, var(--exa-ink) 22%, transparent); transition: transform 0.3s var(--exa-spring);
  }
  .on .knob { transform: translateX(16px); }
  .toggle:active:not(:disabled) .knob { width: 21px; }
  .on:active .knob { transform: translateX(13px); }
  .toggle:focus-visible { outline: none; }
  .toggle:focus-visible .track { box-shadow: 0 0 0 3px var(--exa-accent-soft), 0 0 0 5px var(--exa-accent); }
  .state { font: 600 14px var(--exa-f-ui); color: var(--exa-text); white-space: nowrap; }
  @media (prefers-reduced-motion: reduce) { .knob, .track { transition: none; } }
</style>
