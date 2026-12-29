<script lang="ts">
  import { apertureText, isoText, shutterText } from "../shared/stops.ts";

  /**
   * Under the photo, in camera style: the settings as a camera prints them, and an
   * exposure meter. Chrome, not picture: it follows the theme.
   */
  let { aperture, shutter, iso, exposure, settings, meter, width }: { aperture: number; shutter: number; iso: number; exposure: number; settings: boolean; meter: boolean; width: number } = $props();

  const meterW = $derived(Math.max(96, Math.min(150, width - (settings ? 176 : 0))));
  const showSettings = $derived(settings && width >= meterW + 176);
  const showMeter = $derived(meter);
  const span = 3;
  const pad = 9;
  const xOf = (e: number) => pad + ((Math.max(-span, Math.min(span, e)) + span) / (2 * span)) * (meterW - 2 * pad);
  const ticks = [...Array(19)].map((_, i) => -3 + i / 3);
  const off = $derived(Math.abs(exposure) > span + 0.15);
  const over = $derived(Math.round(exposure));
</script>

<div class="strip" style:width="{width}px">
  {#if showSettings}
    <div class="settings num" aria-label="Camera settings">
      <span>{apertureText(aperture)}</span><span class="dot">·</span><span>{shutterText(shutter)}</span><span class="dot">·</span><span>{isoText(iso)}</span>
    </div>
  {/if}
  {#if showMeter}
    <svg class="meter" width={meterW} height="26" viewBox="0 0 {meterW} 26" role="img" aria-label="Exposure meter: {exposure >= 0 ? '+' : '−'}{Math.abs(exposure).toFixed(1)} stops">
      {#each ticks as t (t)}
        {@const major = Math.abs(t - Math.round(t)) < 1e-6}
        <line class="tick" class:major class:zero={Math.abs(t) < 1e-6} x1={xOf(t)} x2={xOf(t)} y1={major ? 4 : 6} y2="11" />
      {/each}
      <line class="rule" x1={pad} x2={meterW - pad} y1="11" y2="11" />
      {#if !(off && exposure < 0)}<text class="end num" x={pad} y="23">−</text>{/if}
      {#if !(off && exposure > 0)}<text class="end num" x={meterW - pad} y="23">+</text>{/if}
      {#if off}
        <text class="far num" x={exposure > 0 ? meterW - pad - 11 : pad + 11} y="23">{over > 0 ? `+${over}` : `−${-over}`}</text>
      {/if}
      <g class="marker" class:off transform="translate({xOf(exposure).toFixed(2)} 0)">
        {#if off}
          <path d={exposure > 0 ? "M-3 12.5 L3 15.5 L-3 18.5" : "M3 12.5 L-3 15.5 L3 18.5"} />
        {:else}
          <path d="M0 12.5 L4 18 L-4 18 Z" />
        {/if}
      </g>
    </svg>
  {/if}
</div>

<style>
  .strip { display: flex; align-items: center; justify-content: space-between; gap: 10px; height: 28px; margin: 0 auto; }
  .settings { font-size: 12.5px; font-weight: 600; color: var(--exa-text); white-space: nowrap; display: flex; gap: 5px; }
  .dot { color: var(--exa-faint); }
  .meter { flex: none; margin-left: auto; overflow: visible; }
  .tick { stroke: var(--exa-axis); stroke-width: var(--exa-stroke-1); stroke-linecap: round; }
  .tick.major { stroke: var(--exa-muted); }
  .tick.zero { stroke: var(--exa-ink); stroke-width: var(--exa-stroke-2); }
  .rule { stroke: var(--exa-axis); stroke-width: var(--exa-stroke-1); }
  text { font-size: 12px; text-anchor: middle; fill: var(--exa-muted); font-weight: 600; }
  .far { fill: var(--exa-warn); font-size: 11.5px; }
  .marker path { fill: var(--exa-accent); stroke: var(--exa-accent); stroke-width: 1.5px; stroke-linejoin: round; stroke-linecap: round; }
  .marker.off path { fill: none; stroke: var(--exa-warn); stroke-width: var(--exa-stroke-2); }
</style>
