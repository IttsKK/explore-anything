<script lang="ts">
  import { GLYPHS, NATURAL } from "./glyphs.ts";
  import type { Layer } from "./layers.ts";
  import { paint, type SceneColour } from "./palette.ts";
  import type { BackdropName } from "./backdrops.ts";
  import { BACKDROP } from "./backdrops.ts";

  /** One flat layer of the photo: its own SVG, in frame px, blurred as a whole by the GPU. */
  let { layer, uid, backdrop, horizon }: { layer: Layer; uid: string; backdrop: BackdropName; horizon: number } = $props();

  const box = $derived(layer.box);
  const view = $derived(`${box.l.toFixed(1)} ${box.t.toFixed(1)} ${(box.r - box.l).toFixed(1)} ${(box.b - box.t).toFixed(1)}`);
  const tint = $derived(layer.type === "subject" ? BACKDROP[backdrop].tint : undefined);
  const blur = $derived(
    layer.type === "lights" ? "blur(0.6px)" : [layer.sigma > 0 ? `blur(${layer.sigma.toFixed(2)}px)` : "", tint ?? ""].filter(Boolean).join(" ") || "none",
  );
  const colour = (c: SceneColour | "main" | undefined, tone: string | undefined, natural: SceneColour) =>
    c === undefined ? "none" : c === "main" ? (tone ? paint(`tone-${tone}`) : paint(natural)) : paint(c);
  const glyphId = $derived(`g-${uid}-${layer.key.replace(/\W/g, "_")}`);
</script>

<svg
  class="layer"
  class:lights={layer.type === "lights"}
  style:left="{box.l}px"
  style:top="{box.t}px"
  style:width="{box.r - box.l}px"
  style:height="{box.b - box.t}px"
  style:filter={blur}
  viewBox={view}
  aria-hidden="true"
>
  {#if layer.type === "shapes"}
    {#if layer.sky}
      {@const sky = BACKDROP[backdrop].sky}
      <defs>
        <linearGradient id="sky-{uid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={horizon}>
          <stop offset="0" style:stop-color={paint(sky[0])} />
          <stop offset="1" style:stop-color={paint(sky[1])} />
        </linearGradient>
      </defs>
      <rect x={box.l} y={box.t} width={box.r - box.l} height={horizon - box.t + 1} fill="url(#sky-{uid})" />
    {/if}
    {#each layer.shapes as shape, i (i)}
      <path d={shape.d} fill={shape.fill ? paint(shape.fill) : "none"} stroke={shape.stroke ? paint(shape.stroke) : "none"} stroke-width={shape.width ?? 0} stroke-linecap="round" />
    {/each}
  {:else if layer.type === "subject"}
    {@const at = layer.at}
    <defs>
      <g id={glyphId} transform="translate({at.x.toFixed(2)} {at.y.toFixed(2)}) scale({at.scale.toFixed(4)})">
        {#each GLYPHS[at.kind] as part, i (i)}
          <path
            d={part.d}
            fill={colour(part.fill, layer.tone, NATURAL[at.kind])}
            stroke={colour(part.stroke, layer.tone, NATURAL[at.kind])}
            stroke-width={part.width ?? 0}
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        {/each}
      </g>
    </defs>
    {#if layer.copies.length === 1}
      <use href="#{glyphId}" />
    {:else}
      <!-- A moving subject: copies along its path, added together, average what the shutter saw. -->
      <g class="smear">
        {#each layer.copies as dx, i (i)}
          <use href="#{glyphId}" x={dx.toFixed(2)} opacity={1 / layer.copies.length} />
        {/each}
      </g>
    {/if}
  {:else}
    {#each layer.discs as d (d.key)}
      <circle class="disc" cx={d.x.toFixed(2)} cy={d.y.toFixed(2)} r={d.r.toFixed(2)} opacity={d.o.toFixed(3)} />
    {/each}
  {/if}
</svg>

<style>
  .layer { position: absolute; display: block; overflow: hidden; will-change: filter; pointer-events: none; }
  .smear { isolation: isolate; }
  .smear use { mix-blend-mode: plus-lighter; }
  /* Point lights: true discs of the blur's size, glowing; light adds where discs overlap. */
  .lights { mix-blend-mode: screen; }
  .disc { fill: var(--c-glow); stroke: var(--c-bulb); stroke-width: 1px; stroke-opacity: 0.45; mix-blend-mode: screen; }
</style>
