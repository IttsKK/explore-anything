<script lang="ts">
  import { drawIn, fadeIn, fadeOut, heatColour } from "@explore/kit-core";
  import { arrowHead, length, slice, toPath, type Pt } from "./geometry.ts";
  import type { ChartEdge } from "./spec.ts";

  interface Props {
    edge: ChartEdge;
    /** Its id, for beats. */
    id: string;
    points: Pt[];
    lit: boolean;
    up: boolean;
    clickable: boolean;
    toggle: () => void;
    delay: number;
  }
  let { edge, id, points, lit, up, clickable, toggle, delay }: Props = $props();

  const d = $derived(toPath(points));
  const total = $derived(length(points));
  const end = $derived(edge.style === "arrow" || edge.style === "both" ? arrowHead(points) : "");
  const start = $derived(edge.style === "both" ? arrowHead(points.slice().reverse()) : "");
  // A cut opens a gap in the middle of the line.
  const gap = $derived(toPath(slice(points, Math.max(0, total / 2 - 9), Math.min(total, total / 2 + 9))));
</script>

<g class="edge t-{edge.tone}" data-part={id} style:--heat={edge.heat === undefined ? undefined : heatColour(edge.heat)} style:--exa-flow={edge.heat === undefined ? undefined : "var(--exa-ink)"} class:heat={edge.heat !== undefined} class:lit class:cut={!up} class:dashed={edge.style === "dashed"} class:clickable out:fadeOut>
  {#if clickable}<path class="hit" d={d} onclick={toggle} role="presentation" />{/if}
  <path class="stroke" d={d} use:drawIn={{ delay, duration: 420 }} />
  {#if end}<path class="head" d={end} use:fadeIn={{ delay: delay + 320, duration: 200 }} />{/if}
  {#if start}<path class="head" d={start} use:fadeIn={{ delay: delay + 320, duration: 200 }} />{/if}
  <path class="gap" d={gap} />
  <!-- What a flow beat runs dots along; hidden until one does. -->
  <path d={d} data-flow display="none" />
</g>

<style>

  .edge { --line: color-mix(in srgb, var(--tone) 60%, var(--exa-stock)); }
  /* Coloured by a value on the temperature scale: full strength, so cold and hot read apart. */
  .edge.heat { --line: var(--heat); }
  .edge.lit { --line: var(--exa-accent); }
  .edge.cut { --line: var(--exa-warn); }
  .stroke { fill: none; stroke: var(--line); stroke-width: var(--exa-stroke-2); stroke-linecap: round; stroke-linejoin: round; transition: stroke 0.3s var(--exa-ease), stroke-width 0.2s var(--exa-ease); }
  .lit .stroke { stroke-width: var(--exa-stroke); }
  .dashed .stroke { stroke-dasharray: 5 5; }
  .head { fill: var(--line); stroke: var(--line); stroke-width: 1; stroke-linejoin: round; transition: fill 0.3s var(--exa-ease), stroke 0.3s var(--exa-ease); }
  .gap { fill: none; stroke: var(--exa-stock); stroke-width: 9px; stroke-linecap: butt; opacity: 0; transition: opacity 0.3s var(--exa-ease); pointer-events: none; }
  .cut .gap { opacity: 1; }

  .hit { fill: none; stroke: transparent; stroke-width: 14px; cursor: pointer; }
  .clickable:hover .stroke { stroke-width: var(--exa-stroke); }
</style>
