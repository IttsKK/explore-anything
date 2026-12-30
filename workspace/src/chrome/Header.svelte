<script lang="ts">
  import { onDestroy } from "svelte";
  import type { Host } from "../host.ts";
  import Icon from "./Icon.svelte";

  /**
   * The window's only chrome: what this is, and a few quiet actions. At rest it's
   * invisible, so the window is just its content; hovering the top of the window
   * fades it in, with the native window buttons if the host has them. The whole
   * strip drags the window.
   */
  interface Props {
    title: string;
    canUndo: boolean;
    canReset: boolean;
    onundo: () => void;
    onreset: () => void;
    controls?: Host["controls"];
    /** Back to the learner's lessons, where the host has them. */
    onhome?: (() => void) | undefined;
    /** Opens the ways to share the lesson, where the host has any. */
    onshare?: (() => void) | undefined;
    /** They're open: the header stays. */
    sharing?: boolean;
  }
  let { title, canUndo, canReset, onundo, onreset, controls, onhome, onshare, sharing = false }: Props = $props();

  let hovered = $state(false);
  let focused = $state(false);
  const shown = $derived(hovered || focused || sharing);
  let leaving: ReturnType<typeof setTimeout> | undefined;

  function enter() {
    clearTimeout(leaving);
    hovered = true;
  }
  /** A short grace period, so brushing past the edge doesn't flicker it. */
  function leave() {
    clearTimeout(leaving);
    leaving = setTimeout(() => (hovered = false), 280);
  }

  // The title starts a set distance after the native buttons, wherever this macOS puts them.
  const AFTER_CONTROLS = 14;
  let inset = $state<number | undefined>(undefined);
  // The buttons' middle goes where the title's middle is, so the two line up exactly.
  let titleEl = $state<HTMLElement>();
  $effect(() => {
    const r = titleEl?.getBoundingClientRect();
    void controls?.show(shown, r && r.height > 0 ? r.top + r.height / 2 : undefined)?.then((end) => {
      if (end) inset = Math.round(end + AFTER_CONTROLS);
    });
  });
  onDestroy(() => {
    clearTimeout(leaving);
  });
</script>

<!-- Leaving the window (even across the native buttons, which the page can't see) hides it too. -->
<svelte:document onmouseleave={leave} />

<div
  role="banner"
  class="header"
  class:shown
  style:padding-left={controls ? `${inset ?? controls.inset}px` : undefined}
  data-tauri-drag-region
  onpointerenter={enter}
  onpointermove={enter}
  onpointerleave={leave}
  onfocusin={() => (focused = true)}
  onfocusout={() => (focused = false)}
>
  {#if !controls && !onhome}<span class="spark" aria-hidden="true" data-tauri-drag-region></span>{/if}
  {#if onhome}<button class="icon on home" title="Your lessons" aria-label="Your lessons" onclick={onhome}><Icon name="lessons" /></button>{/if}
  <h1 class="title" data-tauri-drag-region bind:this={titleEl}>{title}</h1>
  <div class="actions">
    {#if onshare}<button class="icon on" data-share title="Share this lesson" aria-label="Share this lesson" aria-expanded={sharing} onclick={onshare}><Icon name="share" /></button>{/if}
    <button class="icon" class:on={canUndo} disabled={!canUndo} title="Undo (⌘Z)" aria-label="Undo" onclick={onundo}><Icon name="undo" /></button>
    <button class="icon" class:on={canReset} disabled={!canReset} title="Put it back the way it was" aria-label="Reset" onclick={onreset}><Icon name="reset" /></button>
  </div>
</div>

<style>
  .header { height: 44px; flex: none; display: flex; align-items: center; gap: 10px; padding: 0 10px 0 18px; }
  .header > * { opacity: 0; transition: opacity 0.2s ease; }
  .header.shown > * { opacity: 1; }
  .spark { width: 8px; height: 8px; border-radius: 50%; background: var(--exa-accent); box-shadow: 0 0 0 4px var(--exa-accent-soft); flex: none; }
  .title { margin: 0; font-size: 14px; font-weight: 600; letter-spacing: -0.005em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; }
  .actions { display: flex; gap: 2px; }
  .icon {
    width: 30px; height: 30px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none;
    color: var(--exa-muted); cursor: pointer; opacity: 0; pointer-events: none; transition: opacity 0.2s, background 0.15s, color 0.15s;
  }
  .header.shown .icon.on { opacity: 1; pointer-events: auto; }
  .icon:hover { background: var(--exa-hover); color: var(--exa-text); }
  .icon:active { transform: scale(0.94); }
  /* Sits where the title starts, so the title moves over by the button and its gap. */
  .home { flex: none; margin: 0 -4px 0 -6px; }
  @container exa-window (max-height: 440px) { .header { height: 34px; } }
  /* Nothing can hover here, so it's always shown. */
  @media (hover: none) { .header > * { opacity: 1; } .spark, .icon:not(.on) { display: none; } .header .icon.on { opacity: 1; pointer-events: auto; } }
  @media (prefers-reduced-motion: reduce) { .header > *, .icon { transition: none; } }
</style>
