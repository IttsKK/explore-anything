<script lang="ts">
  import { fmt } from "../format.ts";
  import { BEAT, drawIn, fadeIn } from "../motion.ts";
  import { ticks, type Scale } from "../scale.ts";

  /** A coordinate plane drawn inside a parent <svg>: grid, axes and tick numbers. */
  interface Props {
    x: Scale;
    y: Scale;
    grid?: boolean;
    axes?: boolean;
    axisNumbers?: boolean;
    delay?: number;
    tickCount?: number;
  }
  let { x, y, grid = true, axes = true, axisNumbers = true, delay = 0, tickCount = 8 }: Props = $props();

  const xt = $derived(ticks(x.domain, tickCount));
  const yt = $derived(ticks(y.domain, Math.max(3, Math.round(tickCount * ((y.range[0] - y.range[1]) / (x.range[1] - x.range[0]))))));
  const x0 = $derived(Math.min(Math.max(0, x.domain[0]), x.domain[1]));
  const y0 = $derived(Math.min(Math.max(0, y.domain[0]), y.domain[1]));
  const [left, right] = $derived(x.range);
  const [bottom, top] = $derived(y.range);
</script>

{#if grid}
  <g class="grid" use:fadeIn={{ delay, duration: 600 }}>
    {#each xt as t (t)}<line x1={x(t)} x2={x(t)} y1={top} y2={bottom} />{/each}
    {#each yt as t (t)}<line y1={y(t)} y2={y(t)} x1={left} x2={right} />{/each}
  </g>
{/if}
{#if axes}
  <path class="axis" d="M{left} {y(y0)} H{right}" use:drawIn={{ delay: delay + BEAT.frame, duration: 450 }} />
  <path class="axis" d="M{x(x0)} {bottom} V{top}" use:drawIn={{ delay: delay + 80, duration: 450 }} />
{/if}
{#if axisNumbers}
  <g class="num ticks" use:fadeIn={{ delay: delay + 300, duration: 500 }}>
    {#each xt as t (t)}
      {#if t !== x0}<text x={x(t)} y={y(y0) + 15} text-anchor="middle">{fmt(t, Number.isInteger(t) ? 0 : 1)}</text>{/if}
    {/each}
    {#each yt as t (t)}
      {#if t !== y0}<text x={x(x0) - 7} y={y(t) + 4} text-anchor="end">{fmt(t, Number.isInteger(t) ? 0 : 1)}</text>{/if}
    {/each}
  </g>
{/if}

<style>
  .grid line { stroke: var(--exa-grid); stroke-width: 1; }
  .axis { stroke: var(--exa-axis); stroke-width: 1; fill: none; }
  .ticks text { fill: var(--exa-muted); font-size: 11px; }
</style>
