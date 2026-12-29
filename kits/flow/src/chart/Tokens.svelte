<script lang="ts">
  import { fadeIn, fadeOut } from "@explore/kit-core";
  import type { Crowded } from "./crowd.ts";
  import type { Ghost } from "./tokens.ts";

  interface Props {
    markers: Crowded[];
    ghosts: Ghost[];
    s: number;
    delay: number;
  }
  let { markers, ghosts, s, delay }: Props = $props();

  const size = $derived(Math.max(0.85, Math.min(1, s)));
  const deg = (a: number) => ((a * 180) / Math.PI).toFixed(1);

</script>

<g class="tokens" use:fadeIn={{ delay }}>
  {#each markers as m (m.key)}
    {@const tone = m.stuck ? "warn" : m.tone}
    <g class="token t-{tone}" transform="translate({m.x.toFixed(2)} {m.y.toFixed(2)}) scale({size.toFixed(3)})" style:opacity={m.opacity.toFixed(3)} out:fadeOut>
      <!-- Fades in when it shows up somewhere new (a jump), rather than popping. -->
      <g data-part={m.token}><g use:fadeIn={{ duration: 220 }}>
      {#if m.shape === "packet"}
        <g transform="rotate({deg(m.angle)})">
          <rect class="glow" x="-14" y="-9.5" width="28" height="19" rx="9.5" />
          <rect class="mark" x="-9.5" y="-5.5" width="19" height="11" rx="5.5" />
          <circle class="spark" cx="4.5" r="1.8" />
        </g>
      {:else if m.shape === "dot"}
        <circle class="glow" r="10" />
        <circle class="mark" r="5.5" />
      {/if}
      </g></g>
    </g>
  {/each}
  {#each markers as m (m.key)}
    {#if m.count > 1}
      <g class="count t-{m.stuck ? 'warn' : m.tone}" transform="translate({(m.x + 11 * size).toFixed(2)} {(m.y - 11 * size).toFixed(2)})" style:opacity={m.opacity.toFixed(3)}>
        <g data-part={m.token}><circle r="8" /><text dy="0.35em">{m.count}</text></g>
      </g>
    {/if}
  {/each}
  {#each ghosts as g (g.key)}
    <circle class="lost" cx={g.x} cy={g.y} r="6" />
  {/each}
</g>

<style>
  .token .mark { fill: var(--tone); stroke: var(--exa-surface); stroke-width: 1.5px; transition: fill 0.3s var(--exa-ease); }
  .token .glow { fill: var(--tone); opacity: 0.16; transition: fill 0.3s var(--exa-ease); }
  .token .spark { fill: var(--exa-surface); opacity: 0.85; }
  /* A packet lost in transit: a short warn flash where it was, then nothing. */
  .lost { fill: var(--exa-warn); transform-box: fill-box; transform-origin: center; animation: lost 0.7s var(--exa-ease-out) forwards; pointer-events: none; }
  @keyframes lost { from { opacity: 0.95; transform: scale(1); } to { opacity: 0; transform: scale(2.4); } }
  @media (prefers-reduced-motion: reduce) { .lost { animation-duration: 1ms; } }
  /* Several of one stream on one spot (queued before a cut): one token and how many. */
  .count circle { fill: var(--exa-surface); stroke: var(--tone); stroke-width: var(--exa-stroke-1); }
  .count text { font-family: var(--exa-f-num); font-variant-numeric: tabular-nums; font-size: 11px; font-weight: 650; fill: var(--tone); text-anchor: middle; pointer-events: none; }
</style>
