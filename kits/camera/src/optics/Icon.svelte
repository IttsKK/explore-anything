<script lang="ts">
  import { SIZES, type Kind } from "../shared/kinds.ts";
  import { GLYPHS } from "../photo/glyphs.ts";

  /** A subject as a small one-colour silhouette standing on the axis, sized by its real height (gently). */
  let { kind }: { kind: Kind } = $props();
  const size = $derived(SIZES[kind]);
  const px = $derived(Math.max(14, Math.min(40, 20 + 7 * Math.log2(size.h / 0.8))));
  const scale = $derived(px / Math.max(size.h, size.w * 0.9));
</script>

<g class="icon" transform="scale({scale.toFixed(3)})">
  <!-- A surface-coloured halo first, so an icon standing in front of another stays readable. -->
  {#each GLYPHS[kind] as part, i (i)}
    <path class="halo" d={part.d} fill={part.fill ? "var(--exa-stock)" : "none"} stroke-width={(part.stroke ? (part.width ?? 0) : 0) + 3 / scale} stroke-linecap="round" stroke-linejoin="round" />
  {/each}
  {#each GLYPHS[kind] as part, i (i)}
    <path d={part.d} fill={part.fill ? "currentColor" : "none"} stroke={part.stroke ? "currentColor" : "none"} stroke-width={part.width ?? 0} stroke-linecap="round" stroke-linejoin="round" />
  {/each}
</g>

<style>
  .halo { stroke: var(--exa-stock); }
</style>
