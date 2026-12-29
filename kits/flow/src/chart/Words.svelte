<script lang="ts" module>
  import type { ToneName } from "./schema.ts";

  export interface Chip {
    key: string;
    x: number;
    y: number;
    w: number;
    text: string;
    tone: ToneName;
    opacity: number;
    /** How far the words keep from the token's centre: clear of its drag ring. */
    r: number;
  }
  export interface Flag {
    key: string;
    x: number;
    y: number;
    w: number;
    text: string;
    tone: ToneName;
  }
  export interface EdgeWord {
    key: string;
    x: number;
    y: number;
    text: string;
    lit: boolean;
    cut: boolean;
  }
</script>

<script lang="ts">
  import { fadeIn, fadeOut, reducedMotion } from "@explore/kit-core";

  let { chips, flags, words, delay }: { chips: Chip[]; flags: Flag[]; words: EdgeWord[]; delay: number } = $props();

  /** Words that change cross-fade where they stand. */
  const swap = (_: Element) => ({ duration: reducedMotion() ? 0 : 150, css: (t: number) => `opacity: ${t}` });
</script>

<!-- Words on an edge that arrives later wait for it to draw in. -->
<g class="edge-words" use:fadeIn={{ delay }}>
  {#each words as e (e.key)}
    <text class="edge-word" data-part={e.key} class:lit={e.lit} class:cut={e.cut} x={e.x.toFixed(2)} y={e.y.toFixed(2)} dy="0.35em" use:fadeIn={{ delay: 640 }} out:fadeOut>{e.text}</text>
  {/each}
</g>

<g class="flags" use:fadeIn={{ delay }}>
  {#each flags as f (f.key)}
    <g class="flag t-{f.tone}" data-part={f.key} transform="translate({f.x.toFixed(2)} {f.y.toFixed(2)})">
      <path class="pin" d="M-4.5 -6.5L4.5 -6.5L0 0Z" />
      <rect class="body" x={-f.w / 2} y="-25" width={f.w} height="19" rx="6" />
      <text y="-15.5" dy="0.35em">{f.text}</text>
    </g>
  {/each}
</g>

<g class="chips">
  {#each chips as c (c.key)}
    <g class="chip t-{c.tone}" transform="translate({c.x.toFixed(2)} {c.y.toFixed(2)})" style:opacity={c.opacity.toFixed(3)}>
      <g data-part={c.key}>
        <rect style:x="{-c.w / 2}px" style:width="{c.w}px" y="-10" height="20" rx="7" />
        {#key c.text}
          <text dy="0.35em" in:swap out:swap>{c.text}</text>
        {/key}
      </g>
    </g>
  {/each}
</g>

<style>
  text { font-family: var(--exa-f-ui); text-anchor: middle; pointer-events: none; }
  /* Words never catch the pointer: a token's drag ring or a link's handle may sit beside them. */
  .edge-words, .flags, .chips { pointer-events: none; }

  .edge-word { font-size: 12px; font-weight: 550; fill: var(--exa-muted); font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; transition: fill 0.3s var(--exa-ease); }
  .edge-word.lit { fill: var(--exa-accent); }
  .edge-word.cut { fill: var(--exa-warn); }

  .chip rect { fill: var(--exa-surface); stroke: color-mix(in srgb, var(--tone) 55%, var(--exa-surface)); stroke-width: var(--exa-stroke-1); transition: x 0.15s var(--exa-ease), width 0.15s var(--exa-ease), stroke 0.3s; }
  .chip text { font-size: 12px; font-weight: 600; fill: var(--tone); }
  .chip.t-ink text { fill: var(--exa-text); }

  .flag .body, .flag .pin { fill: var(--tone); }
  .flag text { font-size: 12px; font-weight: 650; fill: var(--exa-surface); }
</style>
