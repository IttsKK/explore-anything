<script lang="ts">
  import { fade } from "svelte/transition";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";
  import StagePanel from "../stage/StagePanel.svelte";
  import Caption from "./Caption.svelte";
  import FigureNote from "./FigureNote.svelte";
  import FigureTabs from "./FigureTabs.svelte";

  /**
   * A figure set: the figure takes the window's width, its caption sits under it,
   * and with more than one figure, tabs above switch between them. No steps,
   * no progress, no Continue.
   */
  let { rt, narrow = false }: { rt: WorkspaceRuntime; narrow?: boolean } = $props();
  const tabs = $derived(rt.workspace.plan.length > 1);
</script>

<main class="figures" class:narrow class:tabs in:fade={{ duration: 260, delay: 60 }}>
  {#if tabs}<FigureTabs {rt} />{/if}
  <StagePanel {rt}><FigureNote {rt} /></StagePanel>
  <Caption {rt} />
</main>

<style>
  /* Tabs, then the figure filling what's left, then the caption, which is never pushed out of view. */
  .figures { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 10px; padding: 0 14px 12px; }
  .figures.tabs { grid-template-rows: auto minmax(0, 1fr) auto; gap: 8px; }
  .figures :global(.stage) { min-height: 0; }
  /*
   * Narrow, the parts of a figure stack and shrink to fit above the caption, as wide;
   * only a window too short for a legible figure scrolls.
   */
  .narrow { overflow-y: auto; grid-template-rows: minmax(240px, 1fr) auto; }
  @container exa-window (max-width: 479.98px) { .figures { padding: 0 6px 10px; } }
  .narrow.tabs { grid-template-rows: auto minmax(240px, 1fr) auto; }
  /* A phone on its side: the figure keeps the height, with everything else beside it. */
  @container exa-window (max-height: 440px) and (min-width: 520px) {
    .figures, .figures.tabs { grid-template-columns: minmax(0, 1fr) clamp(190px, 32%, 280px); grid-template-rows: auto minmax(0, 1fr); gap: 6px 14px; padding: 0 10px 8px; overflow: hidden; }
    .figures :global(.stage) { grid-area: 1 / 1 / 3 / 2; padding-block: 6px; }
    .figures :global(.tabs) { grid-area: 1 / 2; flex-direction: column; }
    .figures :global(.caption) { grid-area: 2 / 2; align-content: flex-start; overflow-y: auto; scrollbar-width: thin; }
  }
</style>
