<script lang="ts">
  import { draggable, fadeIn, fadeOut, land, minHit, type Point } from "@explore/kit-core";
  import Shape from "./Shape.svelte";
  import { rgbColour } from "./trueColour.ts";
  import type { HandleItem } from "./scene.ts";
  import { partsOfKey } from "./numbers.ts";

  /**
   * What the learner drags. Bare, it's the standard draggable dot (filled accent, a ring,
   * a lift on hover); with children, those are what you grab, with a small dot at the
   * anchor so it still looks draggable. A handle nothing can move draws no dot at all.
   */
  let {
    it,
    delay,
    childDelay,
    active,
    onmove,
    onend,
    onkey,
  }: {
    it: HandleItem;
    delay: number;
    childDelay: (i: number) => number;
    active: boolean;
    onmove: (p: Point) => void;
    onend: () => void;
    onkey: (e: KeyboardEvent) => void;
  } = $props();
  let dragging = $state(false);
  const bare = $derived(it.children.length === 0);
  // A handle given an exact colour shows it in its dot (a colour picker's thumb).
  const own = $derived(rgbColour(it.style.rgb));
  // Only a handle the learner can move is a slider they can reach with the keyboard.
  const interactive = $derived(
    active ? { role: "slider", "aria-label": `Drag ${it.label ?? it.id ?? "handle"}`, "aria-valuenow": Math.round(it.around ? 0 : it.x), tabindex: 0, onkeydown: onkey } : {},
  );
</script>

{#snippet parts()}
  {#if it.around && active}
    <circle class="track" cx={it.around.x} cy={it.around.y} r={it.around.r} use:fadeIn={{ delay }} />
  {/if}
  {#each it.children as c, i (c.key)}
    <Shape it={c} delay={childDelay(i)} />
  {/each}
  {#if active}
    <g transform="translate({it.x.toFixed(2)} {it.y.toFixed(2)})">
      <g use:land={{ delay: delay + (bare ? 0 : 300) }} data-grip>
        <circle class="hit" use:minHit={bare ? 18 : 12} />
        <circle class="halo" r={bare ? 12 : 8} />
        <circle class="dot" r={bare ? 7 : 4.5} />
      </g>
    </g>
  {/if}
{/snippet}

<!-- One element whether or not the learner can drag it: a handle that flips between the two
     (a step's task changing what's writable) keeps its children instead of drawing them in again. -->
<g
  class="handle t-{it.style.tone}"
  class:active
  class:dragging
  class:carry={active && !bare}
  style:opacity={it.style.opacity}
  style:--tone={own}
  {...interactive}
  use:draggable={{ move: onmove, start: () => (dragging = true), end: () => ((dragging = false), onend()), disabled: !active }}
  out:fadeOut
>
  <g data-part={partsOfKey(it.key)}>{@render parts()}</g>
</g>

<style>

  .handle { outline: none; }
  /* The drag action claims touches for itself; a handle nothing can move leaves the page scrollable. */
  .handle:not(.active) { touch-action: auto !important; }
  .handle.active { cursor: grab; }
  .hit { fill: transparent; }
  .carry.active :global(.shape) { cursor: grab; }
  .dot { fill: var(--tone); stroke: var(--exa-raised); stroke-width: 2.5px; transition: r 0.2s var(--exa-ease-out); }
  .halo { fill: var(--tone); opacity: 0; transition: opacity 0.2s var(--exa-ease), r 0.2s var(--exa-ease-out); }
  .active:hover .halo, .active:focus-visible .halo, .dragging .halo { opacity: 0.18; }
  .active:hover .dot, .active:focus-visible .dot, .dragging .dot { r: 8; }
  .carry.active:hover .dot, .carry.dragging .dot { r: 5.5; }
  .handle:focus-visible .halo { opacity: 0.3; }
  .track { fill: none; stroke: color-mix(in srgb, var(--exa-muted) 55%, var(--exa-stock)); stroke-width: var(--exa-stroke-1); stroke-dasharray: 3 5; }
</style>
