<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import type { Snippet } from "svelte";
  import { isTauri } from "../lib/launch.ts";
  import Glyph from "./Glyph.svelte";

  /**
   * Home's header: where you are, and the way to settings and back. Unlike a
   * lesson's, it always shows, with the window's own buttons beside it. It's as
   * tall as a lesson's header: the app centres those buttons in that height.
   * `tools`: what sits before the settings button (home's grid/list switch).
   */
  let { title, back, onback, onsettings, tools }: { title: string; back: boolean; onback: () => void; onsettings: () => void; tools?: Snippet } = $props();

  const AFTER_CONTROLS = 14;
  const app = isTauri();
  let inset = $state(app ? 94 : 18);
  /** Places the window's buttons (AppKit can move them back on a resize) and starts the title after them. */
  const place = () => void invoke<number | null>("window_controls", { shown: true }).then((end) => end && (inset = Math.round(end + AFTER_CONTROLS))).catch(() => {});
  if (app) place();
</script>

<svelte:window onresize={() => app && place()} />

<div role="banner" class="header" style:padding-left="{inset}px" data-tauri-drag-region>
  {#if back}
    <button class="icon back" onclick={onback} title="Back to your lessons" aria-label="Back to your lessons"><Glyph name="back" /></button>
  {:else if !app}
    <span class="spark" aria-hidden="true" data-tauri-drag-region></span>
  {/if}
  <h1 data-tauri-drag-region>{title}</h1>
  {#if !back}
    {@render tools?.()}
    <button class="icon" onclick={onsettings} title="Settings" aria-label="Settings"><Glyph name="settings" /></button>
  {/if}
</div>

<style>
  .header { height: 44px; margin-bottom: 4px; flex: none; display: flex; align-items: center; gap: 10px; padding-right: 12px; box-sizing: border-box; }
  .spark { width: 8px; height: 8px; border-radius: 50%; background: var(--exa-accent); box-shadow: 0 0 0 4px var(--exa-accent-soft); flex: none; }
  h1 { flex: 1; min-width: 0; margin: 0; font-size: 15px; font-weight: 700; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .icon {
    flex: none; width: 32px; height: 32px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none;
    color: var(--exa-muted); cursor: pointer; transition: background 0.15s, color 0.15s;
  }
  .back { margin: 0 -6px 0 -8px; }
  .icon:hover { background: var(--exa-hover); color: var(--exa-text); }
  .icon:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .icon:active { transform: scale(0.94); }
</style>
