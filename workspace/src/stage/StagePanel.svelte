<script lang="ts">
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";
  import { togglePlay } from "../runtime/motion.ts";
  import { controlLocked, holdNow } from "../runtime/tasks.ts";
  import { samplesFor } from "../lesson/present.ts";
  import { MAX_INNER, pictureWidth } from "../layout/responsive.ts";
  import Controls from "./Controls.svelte";
  import Grid from "./Grid.svelte";
  import Readouts from "./Readouts.svelte";
  import { untrack, type Snippet } from "svelte";

  /**
   * The visual: live numbers on top, the components, and the step's controls underneath, on one panel.
   * Anything passed in (a figure's live note) sits between the components and the controls.
   */
  /** `need` (out): the stage height that shows its whole visual with rows at their legible floor (0 until measured). */
  let { rt, children, need = $bindable(0) }: { rt: WorkspaceRuntime; children?: Snippet; need?: number } = $props();
  let height = $state(0);
  let whole = $state(0);
  let floor = $state(0);
  let wish = $state(0);
  let visual = $state<HTMLElement>();
  /** How wide everything on the panel goes. A lone item with a shape of its own scales as a picture, so a tall window lets it go wider. */
  const inner = $derived.by(() => {
    const [only, ...more] = rt.stage.items;
    const scales = only && !more.length && rt.registry.has(only.kind) && rt.registry.get(only.kind).spec.aspect;
    return scales ? pictureWidth(whole) : MAX_INNER;
  });

  /**
   * `chrome`: what the stage puts round the visual (readouts, controls, padding) at their usual size, which
   * doesn't change as the visual grows. Measured while they're at that size (not dense, below).
   */
  let chrome = $state(0);
  /**
   * A short panel (a short window, or the stacked stage at its cap) where the visual can't get its legible
   * floor beside the readouts and controls at their usual size: they go dense, giving the visual the room.
   */
  let dense = $state(false);
  $effect(() => {
    if (!dense && whole > 0) chrome = whole - height;
  });
  // Both handed up a frame later: they move the very elements they're measured from, and doing that inside
  // their resize callback is a loop the browser reports ("ResizeObserver loop completed with undelivered notifications").
  // Both judge by the usual-size chrome, so they agree: stacked, the stage grows to the usual size when it can
  // (and then isn't dense); only when it can't does it go dense. Judged by the dense size instead, the two
  // chase each other, the stage shrinking because it's dense and going dense because it shrank.
  $effect(() => {
    const next = floor > 0 && whole > 0 ? Math.ceil(Math.max(floor, wish) + chrome) : 0;
    if (next === untrack(() => need)) return;
    const frame = requestAnimationFrame(() => (need = next));
    return () => cancelAnimationFrame(frame);
  });
  $effect(() => {
    const next = floor > 0 && whole > 0 && floor > whole - chrome + 0.5;
    if (next === untrack(() => dense)) return;
    const frame = requestAnimationFrame(() => (dense = next));
    return () => cancelAnimationFrame(frame);
  });

  // The visual home's thumbnail is taken of (see Thumbnails).
  $effect(() => {
    const el = visual;
    rt.thumbs.el = el;
    return () => {
      if (rt.thumbs.el === el) rt.thumbs.el = undefined;
    };
  });

  const step = $derived(rt.builtFor ? rt.workspace.steps[rt.builtFor] : undefined);
  const samples = $derived(step ? samplesFor(step, rt.entry, rt.model) : []);
  /** Held controls show where they stand under a lock: the step's own `locked`, and a checked estimate's guess. */
  const held = $derived(step ? holdNow(rt).values : []);
  const guess = $derived(step?.task?.type === "estimate" && !rt.guessed ? step.task.guess : undefined);
</script>

<section class="stage" class:dense aria-label="Visual" style:--inner="{inner}px" bind:clientHeight={whole}>
  {#if step?.readouts.length}<Readouts readouts={step.readouts} scope={rt.shown} model={rt.model} {samples} counting={rt.beats.counting} {dense} quiet={!!rt.touring} />{/if}
  <div class="visual" bind:clientHeight={height} bind:this={visual} data-beats={rt.beats.key}>
    {#if rt.stage.items.length}<Grid {rt} available={height} bind:floor bind:wish />{/if}
  </div>
  {@render children?.()}
  {#if step?.controls.length || step?.locked?.length}
    <Controls
      names={[...step.controls, ...(step.locked ?? [])]}
      {held}
      current={rt.current}
      model={rt.model}
      locked={(n) => !!rt.touring || !!rt.calling || controlLocked(rt, n)}
      playing={rt.playing}
      unplaced={guess}
      onchange={(n, v, s) => rt.setValue(n, v, s)}
      onplay={(n) => togglePlay(rt, n)}
      {dense}
    />
  {/if}
</section>

<style>
  .stage { display: flex; flex-direction: column; min-height: 0; min-width: 0; background: var(--exa-stock); border-radius: var(--exa-radius-lg); padding: 12px 14px 10px; }
  @container exa-window (max-width: 479.98px) { .stage { padding-inline: 6px; } .stage > :global(.controls), .stage > :global(.readouts) { padding-inline: 8px; } }
  .stage.dense { padding-block: 8px 6px; }
  /* Everything on the panel keeps to the grid's width, centred, however wide the window. */
  .stage > :global(*) { width: 100%; max-width: var(--inner); margin-inline: auto; box-sizing: border-box; }
  .visual { flex: 1; min-height: 0; position: relative; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; }
</style>
