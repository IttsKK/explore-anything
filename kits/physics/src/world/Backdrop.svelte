<script lang="ts">
  import { BEAT, drawIn, fadeIn, fadeOut } from "@explore/kit-core";
  import { hillsOf } from "./hills.ts";
  import { upOf, type Setup } from "./setup.ts";
  import type { Mapper } from "./view.ts";

  /** The fixed world: ground, surfaces (hatched underneath when they grip) and planets. */
  let { setup, m, box, tones, delay }: { setup: Setup; m: Mapper; box: { l: number; r: number; t: number; b: number }; tones: Record<string, string>; delay: (layer: number) => number } = $props();

  /** Short ticks under a surface, about every 9px; none on a frictionless one, so ice reads as a clean line. */
  function hatch(s: Setup["surfaces"][number]): string {
    if (s.friction <= 0) return "";
    const { nx, ny } = upOf(s);
    const ax = m.px(s.ax);
    const ay = m.py(s.ay);
    const bx = m.px(s.bx);
    const by = m.py(s.by);
    const len = Math.hypot(bx - ax, by - ay);
    // Down the screen is +y, so the underside is −(nx, −ny) in px.
    const dx = -nx * 6 - (bx - ax) / (len || 1) * 4;
    const dy = ny * 6 - (by - ay) / (len || 1) * 4;
    // Even spacing near 9px with a tick at each end, so a zoom adds or drops ticks in the middle
    // and the hatch's ends stay put.
    const span = len - 8;
    if (span < 1) return "";
    const n = Math.max(1, Math.round(span / 9));
    let d = "";
    for (let j = 0; j <= n; j++) {
      const s0 = 6 + (span * j) / n;
      const x = ax + ((bx - ax) * s0) / len;
      const y = ay + ((by - ay) * s0) / len;
      d += `M${x.toFixed(1)},${y.toFixed(1)}l${dx.toFixed(1)},${dy.toFixed(1)}`;
    }
    return d;
  }

  const groundY = $derived(setup.ground ? m.py(setup.ground.y) : 0);
  // Slopes that make a solid hill are filled like the ground under them, and not hatched.
  const hills = $derived(hillsOf(setup));
  const solid = $derived(new Set(hills.flatMap((h) => h.ids)));
  const outline = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${m.px(x).toFixed(1)},${m.py(y).toFixed(1)}`).join("") + "Z";
</script>

{#if setup.ground}
  <g class="ground">
    <rect class="band" x={box.l} y={groundY} width={box.r - box.l} height={Math.max(0, box.b - groundY)} use:fadeIn={{ delay: delay(BEAT.frame) }} />
    <line class="line" x1={box.l} x2={box.r} y1={groundY} y2={groundY} use:drawIn={{ delay: delay(BEAT.frame), duration: 600 }} />
  </g>
{/if}

{#each setup.attractors as a (a.id)}
  <circle class="planet" data-part={a.id} cx={m.px(a.x)} cy={m.py(a.y)} r={Math.max(2, a.radius * m.k)} use:drawIn={{ delay: delay(BEAT.frame), duration: 900 }} out:fadeOut />
{/each}

{#each hills as hl (hl.ids.join())}
  <path class="hill" d={outline(hl.points)} use:fadeIn={{ delay: delay(BEAT.frame) + 150 }} out:fadeOut />
{/each}

{#each setup.surfaces as s (s.id)}
  <g class="surface t-{tones[s.id] ?? 'ink'}" data-part={s.id} out:fadeOut>
    {#if !solid.has(s.id)}<path class="hatch" d={hatch(s)} use:fadeIn={{ delay: delay(BEAT.stroke) + 300 }} />{/if}
    <line class="line" x1={m.px(s.ax)} y1={m.py(s.ay)} x2={m.px(s.bx)} y2={m.py(s.by)} use:drawIn={{ delay: delay(BEAT.frame) + 150, duration: 600 }} />
  </g>
{/each}

<style>
  .band { fill: color-mix(in srgb, var(--exa-muted) 9%, var(--exa-stock)); }
  .ground .line { stroke: var(--exa-ink); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  .planet { fill: color-mix(in srgb, var(--exa-muted) 9%, var(--exa-stock)); stroke: var(--exa-ink); stroke-width: var(--exa-stroke-2); }
  .hill { fill: color-mix(in srgb, var(--exa-muted) 9%, var(--exa-stock)); stroke: none; }
  .surface .line { stroke: var(--tone); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  .hatch { fill: none; stroke: var(--exa-muted); stroke-width: 1; stroke-linecap: round; opacity: 0.7; }
</style>
