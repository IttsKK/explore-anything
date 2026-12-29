<script lang="ts">
  import { fadeIn, fadeOut, land, type Rect } from "@explore/kit-core";
  import { colourClass } from "./fields.ts";
  import type { GridItem } from "./scene.ts";

  /** A grid: cells and their symbols as a few paths, the done cells tinted, the newest landing, and a band over the row or column in focus. */
  let { it, delay, bands }: { it: GridItem; delay: number; bands: Rect[] } = $props();
  const g = $derived(it.g);
  const st = $derived(it.style);
</script>

<g class="grid {colourClass(st)}" class:focus={st.focus} class:dense={g.dense} style:opacity={st.opacity} use:fadeIn={{ delay, duration: 450 }} out:fadeOut>
  <path class="glow" d="M{g.box.l},{g.box.t}H{g.box.r}V{g.box.b}H{g.box.l}Z" />
  <path class="cellfill" d="M{g.box.l},{g.box.t}H{g.box.r}V{g.box.b}H{g.box.l}Z" />
  {#if g.checker}<path class="checker" d={g.checker} />{/if}
  <path class="done" d={g.done} />
  {#if g.newest}
    {#key g.newest.i}
      <rect class="newest" x={g.newest.x} y={g.newest.y} width={g.cell} height={g.cell} use:land out:fadeOut={{ duration: 300 }} />
    {/key}
  {/if}
  {#each bands as b, i (i)}
    <rect class="band" x={b.l} y={b.t} width={b.r - b.l} height={b.b - b.t} rx="3" />
  {/each}
  <path class="lines" d={g.lines} />
  <path class="outline" d={g.outline} />
  {#each g.marks as m (m.key)}
    <path class="mark m-{m.mark} {m.colour}" class:real={m.real} d={m.d} />
  {/each}
  {#each g.letters as l (l.key)}
    <text class="letter {l.colour}" x={l.x} y={l.y} dy="0.35em" font-size={l.size}>{l.text}</text>
  {/each}
  {#each g.numbers as n (n.key)}
    <text class="number" x={n.x} y={n.y} dy="0.35em" text-anchor={n.anchor}>{n.text}</text>
  {/each}
</g>

<style>
  .cellfill { fill: var(--exa-surface); opacity: 0.55; }
  .checker { fill: color-mix(in srgb, var(--exa-ink) 9%, var(--exa-stock)); }
  .done { fill: color-mix(in srgb, var(--tone) 13%, var(--exa-stock)); transition: fill 0.35s var(--exa-ease); }
  .newest { fill: color-mix(in srgb, var(--exa-accent) 32%, var(--exa-stock)); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-1); }
  .band { fill: color-mix(in srgb, var(--exa-accent) 10%, transparent); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); }
  /* Like a plot: the edge in the axis tone, the lines between cells lighter, and lighter still when cells are small. */
  .outline { fill: none; stroke: var(--exa-axis); stroke-width: var(--exa-stroke-1); stroke-linejoin: round; }
  .lines { fill: none; stroke: color-mix(in srgb, var(--exa-axis) 60%, var(--exa-grid)); stroke-width: var(--exa-stroke-1); }
  .dense .lines { stroke: color-mix(in srgb, var(--exa-axis) 30%, var(--exa-grid)); stroke-width: 1px; }
  .mark { fill: none; stroke: var(--tone); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  .m-dot, .m-fill { fill: var(--tone); stroke: none; }
  .m-fill { fill: color-mix(in srgb, var(--tone) 42%, var(--exa-stock)); }
  /* A hue is the thing's real colour: a pixel picture's cells are painted in it. */
  .m-fill.real { fill: var(--tone); }
  .glow { fill: none; stroke: var(--exa-accent); stroke-width: 10px; stroke-linejoin: round; opacity: 0; transition: opacity 0.35s var(--exa-ease); }
  .focus .glow { opacity: 0.2; }

  text { font-family: var(--exa-f-ui); text-anchor: middle; pointer-events: none; font-variant-numeric: tabular-nums; }
  .letter { font-weight: 650; fill: var(--tone); }
  .letter.t-ink { fill: var(--exa-text); }
  .number { font-size: 11px; font-weight: 500; fill: var(--exa-muted); }
</style>
