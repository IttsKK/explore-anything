<script lang="ts">
  import { spot, type Lens } from "../shared/optics.ts";
  import { closeScale, edgeRay } from "./geometry.ts";

  /**
   * The sensor plane under a magnifier, at true scale: each cone's edge rays
   * crossing it, its blur spot as a bold bar, and the sharpness limit's two ticks.
   * At the diagram's own scale (q px per mm) these are fractions of a pixel.
   */
  let { cx, cy, r, L, rays, uid, q }: { cx: number; cy: number; r: number; L: Lens; rays: { id: string; d: number; tone: string }[]; uid: string; q: number } = $props();

  const K = $derived(closeScale(Math.max(...rays.map((ray) => spot(L, ray.d)).filter(Number.isFinite), 0), r));
  const zoom = $derived(K / q);
  const reach = $derived(r * 3);
  /** An edge ray as a long line through the close-up (sensor mm → px about the centre). */
  const line = (d: number, sign: 1 | -1) => {
    const e = edgeRay(L, d, sign);
    const len = Math.hypot(e.dx, e.dy) || 1;
    const ux = e.dx / len;
    const uy = e.dy / len;
    // The point on the ray nearest the sensor plane's centre (0, 0), in mm.
    const t = -(e.x0 * ux + e.y0 * uy);
    const px = e.x0 + ux * t;
    const py = e.y0 + uy * t;
    const at = (k: number) => `${(cx + (px + ux * k) * K).toFixed(1)} ${(cy - (py + uy * k) * K).toFixed(1)}`;
    return `M${at(-reach / K)}L${at(reach / K)}`;
  };
  const bars = $derived(rays.map((ray) => ({ ...ray, half: Math.min((spot(L, ray.d) / 2) * K, r * 2) })));
  const limit = $derived((L.coc / 2) * K);
  /** What the bar under it measures, mm: long enough to see at this scale. */
  const unit = $derived([0.1, 0.2, 0.5, 1, 2, 5, 10].find((u) => u * K >= 22) ?? 20);
  const bar = $derived(unit * K);
  const zoomText = $derived(`×${zoom >= 100 ? Math.round(zoom / 10) * 10 : Math.round(zoom)}`);
</script>

<g class="close-up">
  <defs>
    <clipPath id="lens-{uid}"><circle {cx} {cy} {r} /></clipPath>
  </defs>
  <circle class="disc" {cx} {cy} {r} />
  <g clip-path="url(#lens-{uid})">
    <line class="axis" x1={cx - r} x2={cx + r} y1={cy} y2={cy} />
    {#each bars as b (b.id)}
      <g class="t-{b.tone}">
        <path class="ray" d={line(b.d, 1)} />
        <path class="ray" d={line(b.d, -1)} />
      </g>
    {/each}
    <line class="plane" x1={cx} x2={cx} y1={cy - r} y2={cy + r} />
    {#each bars as b (b.id)}
      <line class="bar t-{b.tone}" x1={cx} x2={cx} y1={cy - b.half} y2={cy + b.half} />
    {/each}
    <line class="limit" x1={cx - 7} x2={cx + 7} y1={cy - limit} y2={cy - limit} />
    <line class="limit" x1={cx - 7} x2={cx + 7} y1={cy + limit} y2={cy + limit} />
  </g>
  <circle class="rim" {cx} {cy} {r} />
  <text class="zoom num" x={cx} y={cy - r - 8}>{zoomText}</text>
  <g class="scale">
    <!-- Bar and label centred under the disc as one ~bar + 46 px row. -->
    <line x1={cx - (bar + 46) / 2} x2={cx - (bar + 46) / 2 + bar} y1={cy + r + 12} y2={cy + r + 12} />
    <text class="num" x={cx - (bar + 46) / 2 + bar + 6} y={cy + r + 12} dy="0.35em">{unit} mm</text>
  </g>
</g>

<style>
  .disc { fill: var(--exa-surface); }
  .rim { fill: none; stroke: var(--exa-axis); stroke-width: var(--exa-stroke-1); }
  .axis { stroke: var(--exa-grid); stroke-width: var(--exa-stroke-1); }
  .plane { stroke: var(--exa-ink); stroke-width: var(--exa-stroke-1); opacity: 0.5; }
  .ray { fill: none; stroke: var(--tone); stroke-width: var(--exa-stroke-1); opacity: 0.75; }
  .bar { stroke: var(--tone); stroke-width: 4px; stroke-linecap: round; }
  .limit { stroke: var(--exa-ok); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  .scale line { stroke: var(--exa-muted); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  text { font-size: 11.5px; fill: var(--exa-muted); font-family: var(--exa-f-ui); font-weight: 600; paint-order: stroke; stroke: var(--exa-stock); stroke-width: 3px; stroke-linejoin: round; }
  .zoom { text-anchor: middle; }
</style>
