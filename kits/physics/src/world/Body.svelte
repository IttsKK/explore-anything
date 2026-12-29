<script lang="ts">
  import type { Shape } from "./setup.ts";

  /**
   * One body about its centre, at the size frame.ts gives it (true size, or
   * grown to stay readable: size.ts): a ball with a spoke so rolling shows, a
   * rounded block, a thin sheet. A ghost is a dashed outline.
   */
  let { shape, w, h, ghost = false }: { shape: Shape; w: number; h: number; ghost?: boolean } = $props();

  const r = $derived(Math.max(3, w / 2));
  const bw = $derived(Math.max(4, w));
  const bh = $derived(Math.max(3, h));
  const corner = $derived(Math.min(bw, bh) * (shape === "sheet" ? 0.5 : 0.14));
</script>

{#if shape === "ball"}
  <circle class="shape" class:ghost {r} />
  {#if !ghost && r >= 5}<line class="spoke" x1="0" y1="0" x2={r * 0.72} y2="0" />{/if}
{:else}
  <rect class="shape" class:ghost x={-bw / 2} y={-bh / 2} width={bw} height={bh} rx={corner} />
{/if}

<style>
  .shape { fill: var(--tone); stroke: var(--exa-stock); stroke-width: 1; }
  .shape.ghost { fill: color-mix(in srgb, var(--exa-muted) 8%, transparent); stroke: var(--exa-muted); stroke-width: 1.4; stroke-dasharray: 4 3; }
  .spoke { stroke: var(--exa-stock); stroke-width: 1.6; stroke-linecap: round; opacity: 0.85; }
</style>
