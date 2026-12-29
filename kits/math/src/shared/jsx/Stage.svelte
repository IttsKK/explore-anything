<script lang="ts" generics="M">
  import { untrack } from "svelte";
  import type { Scene } from "./scene.ts";

  /**
   * Hosts a JSXGraph scene: fills its box, follows size and theme changes, and
   * re-syncs whenever the model changes. Also owns the label styles every scene uses.
   */
  let { model, create, label = "Diagram" }: { model: M; create: (el: HTMLElement) => Scene<M>; label?: string } = $props();

  let el: HTMLDivElement;
  let scene: Scene<M> | undefined;
  const current = () => $state.snapshot(model) as M;

  $effect(() => {
    const s = untrack(() => create(el));
    scene = s;
    const observer = new ResizeObserver(([entry]) => entry && s.resize(entry.contentRect.width, entry.contentRect.height, untrack(current)));
    observer.observe(el);
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    const restyle = () => s.restyle(untrack(current));
    scheme.addEventListener("change", restyle);
    return () => {
      observer.disconnect();
      scheme.removeEventListener("change", restyle);
      s.destroy();
    };
  });

  // Every change to the description (learner drags, sliders, undo, bindings, the AI) flows through here.
  $effect(() => {
    const m = current();
    scene?.sync(m);
  });
</script>

<div class="stage" bind:this={el} role="img" aria-label={label}></div>

<style>
  .stage { position: relative; flex: 1; min-height: 0; width: 100%; overflow: hidden; touch-action: none; }
  .stage :global(svg) { overflow: visible; }
  .stage :global(.exa-tick) { font: 500 11px var(--exa-f-num); font-variant-numeric: tabular-nums; }
  .stage :global(.exa-name) { font: 600 14px var(--exa-f-ui); white-space: nowrap; }
  .stage :global(.exa-math) { font: italic 400 17px var(--exa-f-math); white-space: nowrap; }
  .stage :global(.exa-point) { font: italic 400 16px var(--exa-f-math); }
  .stage :global(.exa-value) { font: 500 12.5px var(--exa-f-num); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .stage :global(.exa-note) { font: 500 11.5px var(--exa-f-num); white-space: nowrap; }
  .stage :global(.exa-axis) { font: 600 12px var(--exa-f-ui); white-space: nowrap; }
  .stage :global(.exa-text) { font: 500 12.5px var(--exa-f-ui); white-space: nowrap; }
  .stage :global(.exa-category) { font: 500 12px var(--exa-f-ui); white-space: nowrap; }
  /* A soft halo in the panel's colour: a line passing behind a label never makes it hard to read. */
  .stage :global(:is(.exa-tick, .exa-category, .exa-name, .exa-math, .exa-point, .exa-value, .exa-note, .exa-axis, .exa-text)) {
    --halo: var(--exa-stock);
    text-shadow: 0 0 1px var(--halo), 0 0 1px var(--halo), 0 0 2px var(--halo), 0 0 2px var(--halo), 0 0 3px var(--halo), 0 0 4px var(--halo), 0 0 6px var(--halo);
    pointer-events: none;
  }
</style>
