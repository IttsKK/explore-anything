<script lang="ts">
  import "@explore/kit-core/theme.css";
  import { answerHeld } from "@explore/engine";
  import { onDestroy, untrack } from "svelte";
  import { fade } from "svelte/transition";
  import Header from "./chrome/Header.svelte";
  import ClipEditor from "./share/ClipEditor.svelte";
  import FilmStrip from "./share/FilmStrip.svelte";
  import { Recorder } from "./share/recorder.svelte.ts";
  import SharePanel from "./share/SharePanel.svelte";
  import Figures from "./figures/Figures.svelte";
  import StepsPanel from "./lesson/StepsPanel.svelte";
  import type { WorkspaceRuntime } from "./runtime/runtime.svelte.ts";
  import StagePanel from "./stage/StagePanel.svelte";

  let { runtime: rt, theme = "system" }: { runtime: WorkspaceRuntime; theme?: "system" | "light" | "dark" } = $props();

  /**
   * Below this width a figure set's stage gets a floor (Figures). A lesson stacks at the same
   * width, but in CSS (a container query below), so its layout follows the window in the same frame.
   */
  const NARROW = 620;
  let width = $state(0);
  const narrow = $derived(width > 0 && width < NARROW);
  /** Nothing to draw (the plan, still being written): stacked, the steps get the whole window. */
  const bare = $derived(rt.stage.items.length === 0);
  /** A checked estimate keeps its guess and answer side by side: undo and reset wait, and answering again (in the step) is the way back. */
  const held = $derived(answerHeld(rt.workspace, rt.workspace.at));
  /** Stacked, the stage grows to show its whole visual (StagePanel's need), as far as the step's 220px allow. */
  let need = $state(0);

  // Back to the lessons: home shows this lesson as it was left, so take its picture first (briefly).
  const home = $derived(rt.host.home ? () => void rt.thumbs.flush().then(() => rt.host.home?.()) : undefined);

  /** Once there's something written to share. */
  const shareable = $derived((!!rt.host.share || !!rt.host.clip) && Object.keys(rt.workspace.steps).length > 0);
  let sharing = $state(false);
  let root = $state<HTMLElement>();
  const recorder = untrack(() => rt.host.clip) ? new Recorder(untrack(() => rt.host.clip!)) : undefined;
  const filming = $derived(recorder?.state === "starting" || recorder?.state === "recording");
  async function film() {
    sharing = false;
    await recorder!.start(() => root?.querySelector("main"));
    // It couldn't: say why where they pressed.
    if (recorder!.problem) sharing = true;
  }

  onDestroy(() => recorder?.clear());

  function keydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      rt.undo();
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<!-- Nothing in the workspace should start a native drag or a context menu meant for web pages. -->
<div
  class="exa workspace"
  class:filming
  bind:this={root}
  role="application"
  aria-label={rt.workspace.title}
  data-theme={theme === "system" ? undefined : theme}
  bind:clientWidth={width}
  ondragstart={(e) => e.preventDefault()}
  oncontextmenu={(e) => e.preventDefault()}
>
  {#if filming}
    <FilmStrip recorder={recorder!} />
  {:else}
    <Header title={rt.workspace.title} canUndo={rt.canUndo && !held} canReset={rt.dirty && !held} onundo={() => rt.undo()} onreset={() => rt.reset()} controls={rt.host.controls} onhome={home} onshare={shareable ? () => (sharing = !sharing) : undefined} {sharing} />
  {/if}
  {#if sharing}<SharePanel lesson={rt.workspace} host={rt.host} onfilm={() => void film()} onclose={() => (sharing = false)} problem={recorder?.problem ?? ""} />{/if}
  {#if recorder?.state === "done" && recorder.clip}<ClipEditor clip={recorder.clip} title={rt.workspace.title} host={rt.host} onagain={() => { recorder.clear(); void film(); }} onclose={() => recorder.clear()} />{/if}
  {#key rt.workspace.id}
    {#if rt.workspace.figures}
      <Figures {rt} {narrow} />
    {:else}
      <main class="lesson" class:bare style:--stage-need="{need}px" in:fade={{ duration: 260, delay: 60 }}>
        <StagePanel {rt} bind:need />
        <StepsPanel {rt} />
      </main>
    {/if}
  {/key}
</div>

<style>
  /* The window is the card: rounded, with a hairline edge so it holds its shape on any background. */
  .workspace {
    position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; box-sizing: border-box;
    border-radius: var(--exa-radius-lg); box-shadow: inset 0 0 0 1px var(--exa-rule); cursor: default; color: var(--exa-text);
    background: var(--exa-surface); animation: arrive 0.32s var(--exa-spring); container: exa-window / size;
  }
  /* What's only for the learner stays out of their clip. */
  .filming :global(.flag), .filming :global(.end .hint) { visibility: hidden; }
  /*
   * Visual beside the steps when there's room (the steps' column grows a little on big windows).
   * Only CSS changes with the window's size, so nothing is rebuilt (or reset) as it crosses a width,
   * and the layout follows a resize in the same frame.
   */
  .lesson { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) clamp(250px, 34%, 360px); grid-template-rows: minmax(0, 1fr); gap: 14px; padding: 0 14px 14px; }
  /*
   * Narrow and tall (or very narrow): the visual on top, at half the height (less if the window is wide
   * for its height, so it keeps its shape; never so much that the step gets under ~220px), and the step
   * under it, scrolling above its buttons: nothing overlaps, nothing is cut off. Items stacked taller than
   * that, even at their legible floor, get the height they need (--stage-need), still leaving the step its
   * ~220px, so the controls never cut off the bottom of the last one. A narrow window that's
   * short too keeps them side by side, where the visual gets the whole height.
   */
  @container exa-window ((max-width: 619.98px) and (max-aspect-ratio: 10 / 11)) or (max-width: 479.98px) {
    .lesson { grid-template-columns: minmax(0, 1fr); grid-template-rows: max(min(200px, 40%), min(50%, 80cqw + 60px, 100% - 220px), min(var(--stage-need, 0px), 100% - 220px)) minmax(0, 1fr); gap: 12px; }
    .lesson.bare { grid-template-rows: minmax(0, 1fr); }
    .bare :global(.stage) { display: none; }
  }
  /* A phone: the picture gets the width, not the space round it. */
  @container exa-window (max-width: 479.98px) {
    .lesson { padding: 0 6px 10px; }
    .lesson :global(.steps) { padding-inline: 8px; }
  }
  /* A big window (full screen): the steps read a size up, in a column that grows to match. */
  @container exa-window (min-width: 1440px) and (min-height: 860px) {
    .lesson { grid-template-columns: minmax(0, 1fr) clamp(250px, 26%, 420px); }
    .lesson :global(.steps) { zoom: 1.12; }
  }
  @keyframes arrive { from { opacity: 0; transform: scale(0.985); } }
  @media (prefers-reduced-motion: reduce) { .workspace { animation: none; } }
</style>
