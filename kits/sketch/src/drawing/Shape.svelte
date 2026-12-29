<script lang="ts">
  import { drawIn, fadeIn, fadeOut, heatColour, land } from "@explore/kit-core";
  import { colourClass } from "./fields.ts";
  import { rgbColour } from "./trueColour.ts";
  import { Icon } from "@explore/kit-core/ui";
  import { drawTime } from "./enter.ts";
  import { partsOfKey } from "./numbers.ts";
  import type { Item } from "./scene.ts";

  /** One part of the drawing: an outline with its fill and heads, or words. Its delay only matters when it first appears. */
  let { it, delay }: { it: Item; delay: number } = $props();
  const fillDelay = (small: boolean) => (small ? delay : delay + 420);
  // An rgb or heat colour replaces the tone or hue: it's set inline, so it follows a live value as it changes.
  // Tone and hue classes (t-accent, hue-red) set --tone; they're defined once in kit-core's theme.
  const drawn = $derived(it.type !== "grid" && it.type !== "group");
  const rgb = $derived(drawn ? rgbColour(it.style.rgb) : undefined);
  const heat = $derived(rgb ?? (drawn && it.style.heat !== undefined ? heatColour(it.style.heat) : undefined));
  const toneClass = $derived(heat === undefined ? colourClass(it.style) : "t-heat");
</script>

<!-- Tagged with its shape's id and its groups', so a step's beats can bring it in. -->
<g data-part={partsOfKey(it.key)}>
{#if it.type === "shape" && it.icon}
  {@const st = it.style}
  {@const ic = it.icon}
  <g class="shape icon {toneClass}" class:focus={st.focus} style:opacity={st.opacity} style:--tone={heat} out:fadeOut>
    <circle class="glow disc" cx={ic.x} cy={ic.y} r={ic.size * 0.62} data-halo />
    <g use:land={{ delay }} data-exa-id={it.key}><Icon name={ic.name} x={ic.x} y={ic.y} size={ic.size} weight={st.weight} angle={ic.angle} /></g>
  </g>
{:else if it.type === "shape"}
  {@const o = it.o}
  {@const st = it.style}
  <g
    class="shape {toneClass} w-{st.weight} f-{st.fill}"
    class:dashed={st.line === "dashed"}
    class:focus={st.focus}
    style:opacity={st.opacity}
    style:--tone={heat}
    style:--exa-flow={heat && "var(--exa-ink)"}
    out:fadeOut
  >
    {#if o.small}
      <g use:land={{ delay }}>
        <path class="glow" d={o.area ?? o.d} data-halo />
        <path class="fill" d={st.fill === "none" ? "" : (o.area ?? "")} />
        <path class="stroke" class:off={st.line === "none"} d={o.d} data-exa-id={it.key} />
      </g>
    {:else}
      <path class="glow" d={o.d || (o.area ?? "")} data-halo />
      <path class="fill" d={st.fill === "none" ? "" : (o.area ?? "")} use:fadeIn={{ delay: fillDelay(false), duration: 420 }} />
      <path class="stroke" class:off={st.line === "none"} d={o.d} data-exa-id={it.key} use:drawIn={{ delay, duration: drawTime(o.box) }} />
      {#each o.heads as head, i (i)}
        <path class="head" d={head} use:fadeIn={{ delay: delay + drawTime(o.box) - 120, duration: 200 }} />
      {/each}
    {/if}
    {#if it.kind === "line" || it.kind === "arrow" || it.kind === "path"}<path d={o.d} data-flow display="none" />{/if}
  </g>
{:else if it.type === "text"}
  <text
    class="words {toneClass}"
    class:large={it.bold}
    class:true-colour={rgb !== undefined}
    class:focus={it.style.focus}
    x={it.x}
    y={it.y}
    dy="0.35em"
    text-anchor={it.anchor}
    font-size={it.size}
    style:opacity={it.style.opacity}
    style:--tone={heat}
    transform={it.angle ? `rotate(${it.angle.toFixed(2)} ${it.x.toFixed(2)} ${it.y.toFixed(2)})` : undefined}
    use:fadeIn={{ delay }}
    out:fadeOut>{it.text}</text
  >
{/if}
</g>

<style>
  /* --tone comes from the t-<tone> and hue-<hue> classes in kit-core's theme (colours.css). */
  .icon { color: var(--tone); transition: color 0.35s var(--exa-ease); }
  .icon.t-muted { color: color-mix(in srgb, var(--exa-muted) 80%, var(--exa-stock)); }
  .icon :global(.exa-icon path) { transition: stroke-width 0.35s var(--exa-ease); }
  .glow.disc { fill: var(--exa-accent); stroke: none; }
  .focus .glow.disc { opacity: 0.14; }

  path { transition: fill 0.35s var(--exa-ease), stroke 0.35s var(--exa-ease), stroke-width 0.35s var(--exa-ease), opacity 0.35s var(--exa-ease); }
  .stroke { fill: none; stroke: var(--tone); stroke-width: var(--exa-stroke-2); stroke-linecap: round; stroke-linejoin: round; }
  .t-muted .stroke { stroke: color-mix(in srgb, var(--exa-muted) 80%, var(--exa-stock)); }
  .w-fine .stroke { stroke-width: var(--exa-stroke-1); }
  .w-bold .stroke { stroke-width: var(--exa-stroke); }
  .dashed .stroke { stroke-dasharray: 5 5; }
  .w-fine.dashed .stroke { stroke-dasharray: 3.5 4; }
  .stroke.off { stroke: transparent; }
  .fill { stroke: none; fill: transparent; }
  .f-soft .fill { fill: color-mix(in srgb, var(--tone) var(--soft, 16%), var(--exa-stock)); }
  /* Dark tones wash out heavier than coloured ones; ink and muted soft fills stay light. */
  .t-ink, .t-muted { --soft: 9%; }
  .f-solid .fill { fill: var(--tone); }
  .head { fill: var(--tone); stroke: var(--tone); stroke-width: 1px; stroke-linejoin: round; }
  .t-muted .head { fill: color-mix(in srgb, var(--exa-muted) 80%, var(--exa-stock)); stroke: color-mix(in srgb, var(--exa-muted) 80%, var(--exa-stock)); }

  /* What the step is about glows softly in accent. */
  .glow { fill: none; stroke: var(--exa-accent); stroke-width: 10px; stroke-linejoin: round; stroke-linecap: round; opacity: 0; }
  .focus .glow { opacity: 0.2; }
  .focus.w-fine .glow { stroke-width: 7px; opacity: 0.16; }

  .words {
    font-family: var(--exa-f-ui); font-weight: 500; fill: var(--tone); font-variant-numeric: tabular-nums;
    paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; pointer-events: none;
    transition: fill 0.35s var(--exa-ease);
  }
  .words.t-ink { fill: var(--exa-text); }
  .words.t-muted { fill: var(--exa-muted); }
  .words.large { font-weight: 650; }
  .words.focus { fill: var(--exa-accent); }
  /* Words in an exact colour show it as it is: no halo to lift them off what's behind, and no focus tint. */
  .words.true-colour { stroke: none; fill: var(--tone); }
</style>
