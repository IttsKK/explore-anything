<script lang="ts">
  import { draggable, fadeIn, minHit, type Point } from "@explore/kit-core";
  import type { Crowded } from "./crowd.ts";

  /**
   * The drag rings of tokens the learner can move. They sit above the boxes: a token
   * waiting at a node passes under its box, but its ring must still be grabbable.
   */
  interface Props {
    markers: Crowded[];
    s: number;
    delay: number;
    grab: (token: string, p: Point) => void;
    release: (token: string) => void;
    step: (token: string, by: number) => void;
  }
  let { markers, s, delay, grab, release, step }: Props = $props();

  const size = $derived(Math.max(0.85, Math.min(1, s)));

  function key(token: string, e: KeyboardEvent) {
    const by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    step(token, by);
  }
</script>

<g class="grips" use:fadeIn={{ delay }}>
  {#each markers.filter((m) => m.drag && m.lead) as m (m.token)}
    <g
      class="grip t-{m.stuck ? 'warn' : m.tone}"
      transform="translate({m.x.toFixed(2)} {m.y.toFixed(2)}) scale({size.toFixed(3)})"
      style:opacity={m.opacity.toFixed(3)}
      role="slider"
      tabindex="0"
      aria-label="Move {m.token} along its route"
      aria-valuenow={0}
      use:draggable={{ move: (p) => grab(m.token, p), end: () => release(m.token) }}
      onkeydown={(e) => key(m.token, e)}
    >
      <circle class="target" use:minHit={16} />
      <circle class="ring" r="11" />
    </g>
  {/each}
</g>

<style>
  .grip { cursor: grab; outline: none; }
  .grip .target { fill: transparent; }
  .grip .ring { fill: none; stroke: var(--tone); stroke-width: var(--exa-stroke-1); opacity: 0.45; transition: opacity 0.15s var(--exa-ease), r 0.15s var(--exa-ease); }
  .grip:hover .ring, .grip:focus-visible .ring { opacity: 0.9; r: 12.5; }
</style>
