<script lang="ts">
  import { draggable, minHit, type Point } from "@explore/kit-core";
  import type { Layout } from "./layout.ts";

  interface Slice {
    id: string;
    tone: string;
    x0: number;
    x1: number;
    /** Fraction of its slice still in the pool, 0–1. */
    full: number;
    share: number;
  }
  interface Divider {
    /** The divider after slice `i`. */
    i: number;
    x: number;
    text: string;
  }
  let {
    L,
    parts,
    dividers,
    move,
    end,
    nudge,
  }: {
    L: Layout;
    parts: Slice[];
    dividers: Divider[];
    move: (i: number, x: number) => void;
    end: (i: number) => void;
    nudge: (i: number, by: number) => void;
  } = $props();

  const b = $derived(L.bar);
  const GAP = 1.5;
  function key(i: number, e: KeyboardEvent) {
    const by = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    nudge(i, by);
  }
</script>

<g class="bar" data-part="pool">
  {#each parts as s, i (s.id)}
    {@const x = s.x0 + (i > 0 ? GAP : 0)}
    {@const w = Math.max(0, s.x1 - s.x0 - (i > 0 ? GAP : 0) - (i < parts.length - 1 ? GAP : 0))}
    {#if w > 0.5}
      <g class="t-{s.tone}">
        <rect class="slot" {x} y={b.y} width={w} height={b.h} rx="5" />
        <rect class="left" {x} y={b.y + b.h * (1 - s.full)} width={w} height={b.h * s.full} rx="5" />
        {#if w >= 34}
          <text class="pct" x={x + w / 2} y={b.y + b.h / 2} dy="0.35em">{Math.round(s.share * 100)}%</text>
        {/if}
      </g>
    {/if}
  {/each}
  {#each dividers as d (d.i)}
    <g
      class="grip"
      role="slider"
      tabindex="0"
      aria-label="Split between {parts[d.i]?.id} and {parts[d.i + 1]?.id}"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(((d.x - b.x) / b.w) * 100)}
      aria-valuetext={d.text}
      transform="translate({d.x.toFixed(2)} {b.y + b.h / 2})"
      use:draggable={{ move: (p: Point) => move(d.i, p.x), end: () => end(d.i) }}
      onkeydown={(e) => key(d.i, e)}
    >
      <circle class="hit" use:minHit={12} />
      <rect class="knob" x="-5" y={-b.h / 2 - 5} width="10" height={b.h + 10} rx="5" />
      <line x1="0" x2="0" y1={-b.h / 2 + 3} y2={b.h / 2 - 3} />
    </g>
  {/each}
</g>

<style>
  .slot { fill: var(--tone); fill-opacity: 0.05; stroke: var(--tone); stroke-opacity: 0.28; stroke-width: var(--exa-stroke-1); }
  .left { fill: var(--tone); fill-opacity: 0.2; }
  .pct { font-family: var(--exa-f-num); font-size: 12px; font-weight: 650; fill: var(--exa-text); text-anchor: middle; font-variant-numeric: tabular-nums; pointer-events: none; paint-order: stroke; stroke: var(--exa-stock); stroke-width: 3px; stroke-linejoin: round; }
  .grip { cursor: grab; outline: none; }
  .hit { fill: transparent; }
  .knob { fill: var(--exa-surface); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); transition: stroke-width 120ms; }
  .grip line { stroke: var(--exa-accent); stroke-width: var(--exa-stroke-1); stroke-linecap: round; }
  .grip:hover .knob, .grip:focus-visible .knob { stroke-width: 3; }
  .grip:focus-visible .knob { filter: drop-shadow(0 0 3px var(--exa-accent)); }
</style>
