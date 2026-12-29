<script lang="ts">
  import { personPath, starPath, type Shape } from "./glyphs.ts";

  /**
   * One item, centred on (0, 0) in a box of size `s`, in its tone (`--tone`,
   * set by the parent). Solid items are filled; hollow ones are outlines, for
   * "not yet" or "not this one".
   */
  let { shape, s, solid, turn = 0 }: { shape: Shape; s: number; solid: boolean; turn?: number } = $props();

  const person = $derived(personPath(s));
</script>

<g class="glyph" class:solid transform={turn ? `rotate(${turn.toFixed(1)})` : undefined}>
  {#if shape === "dot"}
    <circle class="body" r={s * 0.36} />
  {:else if shape === "person"}
    <circle class="body" cy={person.head.cy} r={person.head.r} />
    <path class="body" d={person.body} />
  {:else if shape === "coin"}
    <circle class="body" r={s * 0.43} />
    <circle class="detail" r={s * 0.29} />
  {:else if shape === "square"}
    <rect class="body" x={-s * 0.38} y={-s * 0.38} width={s * 0.76} height={s * 0.76} rx={s * 0.13} />
  {:else if shape === "card"}
    <rect class="body" x={-s * 0.3} y={-s * 0.42} width={s * 0.6} height={s * 0.84} rx={s * 0.08} />
    <path class="pip" d="M0 {-s * 0.17}L{s * 0.12} 0L0 {s * 0.17}L{-s * 0.12} 0Z" />
  {:else}
    <path class="body" d={starPath(s * 0.46)} />
  {/if}
</g>

<style>
  .body {
    fill: color-mix(in srgb, var(--tone) 9%, var(--exa-stock));
    stroke: var(--tone);
    stroke-width: 1.6px;
    stroke-linejoin: round;
    transition: fill 0.3s var(--exa-ease), stroke 0.3s var(--exa-ease), stroke-width 0.3s var(--exa-ease);
  }
  /* Same outline either way, so solid and hollow items are exactly the same size: only the fill says which. */
  .solid .body { fill: var(--tone); }
  .detail { fill: none; stroke: var(--tone); stroke-opacity: 0.4; stroke-width: 1.25px; transition: stroke 0.3s var(--exa-ease); }
  .solid .detail { stroke: var(--exa-stock); stroke-opacity: 0.6; }
  .pip { fill: var(--tone); fill-opacity: 0.45; stroke: none; transition: fill 0.3s var(--exa-ease); }
  .solid .pip { fill: var(--exa-stock); fill-opacity: 0.75; }
</style>
