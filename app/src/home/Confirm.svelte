<script lang="ts">
  import { fade, scale } from "svelte/transition";
  import type { Ask } from "./home.svelte.ts";

  /** Asks before something big: a small card over home. Escape or a click outside cancels. */
  let { ask, onclose }: { ask: Ask; onclose: () => void } = $props();
  let busy = $state(false);
  let dialog = $state<HTMLDivElement>();

  // Focus moves into the card (Tab reaches its buttons), without lighting up a button you didn't pick.
  $effect(() => dialog?.focus());

  async function confirm() {
    busy = true;
    try {
      await ask.run();
    } finally {
      busy = false;
      onclose();
    }
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && !busy && onclose()} />

<div class="scrim" transition:fade={{ duration: 150 }} onclick={() => !busy && onclose()} role="presentation"></div>
<div class="dialog" role="alertdialog" tabindex="-1" bind:this={dialog} aria-modal="true" aria-labelledby="ask-title" aria-describedby="ask-body" transition:scale={{ start: 0.96, duration: 180 }}>
  <h2 id="ask-title">{ask.title}</h2>
  <p id="ask-body">{ask.body}</p>
  <div class="buttons">
    <button class="cancel" onclick={onclose} disabled={busy}>Cancel</button>
    <button class="go" class:danger={ask.danger} onclick={confirm} disabled={busy}>{ask.confirm}</button>
  </div>
</div>

<style>
  .scrim { position: absolute; inset: 0; background: color-mix(in srgb, var(--exa-deep) 22%, transparent); border-radius: inherit; z-index: 10; }
  .dialog {
    position: absolute; z-index: 11; left: 50%; top: 50%; translate: -50% -50%; width: min(360px, calc(100% - 40px)); box-sizing: border-box;
    padding: 20px 20px 16px; border-radius: var(--exa-radius-lg); background: var(--exa-raised); box-shadow: var(--exa-shadow), inset 0 0 0 1px var(--exa-rule);
  }
  h2 { margin: 0 0 6px; font-size: 16px; font-weight: 750; letter-spacing: -0.01em; line-height: 1.3; overflow-wrap: anywhere; }
  p { margin: 0 0 18px; font-size: 13.5px; line-height: 1.5; color: var(--exa-body); }
  .buttons { display: flex; justify-content: flex-end; gap: 8px; }
  button { height: 36px; padding: 0 16px; border: 0; border-radius: 11px; font-size: 13.5px; font-weight: 700; cursor: pointer; transition: transform 0.1s, box-shadow 0.1s; }
  button:disabled { opacity: 0.5; cursor: default; }
  button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
  .cancel { background: var(--exa-stock); color: var(--exa-muted); }
  .cancel:hover:not(:disabled) { color: var(--exa-text); }
  .go { background: var(--exa-accent); color: #fff; box-shadow: 0 3px 0 var(--exa-accent-press); }
  /* Dark text on the warning tone: white on orange is too faint to read in either theme. */
  .go.danger { background: var(--exa-warn); color: var(--exa-deep); box-shadow: 0 3px 0 color-mix(in srgb, var(--exa-warn) 70%, #000); }
  .dialog:focus { outline: none; }
  .go:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 1px 0 var(--exa-accent-press); }
</style>
