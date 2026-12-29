<script lang="ts">
  import { fadeIn, fadeOut, minHit } from "@explore/kit-core";
  import { length, pointAt, type Pt } from "./geometry.ts";

  /**
   * The ringed handle at a clickable edge's middle. It's drawn above the tokens, so a
   * packet passing a short edge slips under it rather than blotting it out.
   */
  interface Props {
    name: string;
    points: Pt[];
    up: boolean;
    toggle: () => void;
    delay: number;
  }
  let { name, points, up, toggle, delay }: Props = $props();

  const mid = $derived(pointAt(points, length(points) / 2));

  function key(e: KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  }
</script>

<g
  class="handle"
  class:cut={!up}
  transform="translate({mid.x.toFixed(2)} {mid.y.toFixed(2)})"
  role="button"
  tabindex="0"
  aria-label="{up ? 'Cut' : 'Mend'} the link {name}"
  onclick={toggle}
  onkeydown={key}
  use:fadeIn={{ delay: delay + 380 }}
  out:fadeOut
>
  <circle class="target" use:minHit={12} />
  <circle class="ring" r="6.5" />
  <circle class="dot" r={up ? 2.5 : 0} />
</g>

<style>
  .handle { cursor: pointer; outline: none; }
  .handle .target { fill: transparent; }
  .handle .ring { fill: var(--exa-surface); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); transition: r 0.15s var(--exa-ease), stroke 0.3s var(--exa-ease); }
  .handle .dot { fill: var(--exa-accent); transition: r 0.2s var(--exa-ease); }
  .cut .ring { stroke: var(--exa-warn); }
  .handle:hover .ring, .handle:focus-visible .ring { r: 7.5; stroke-width: var(--exa-stroke); }
</style>
