<script lang="ts">
  import { BEAT, drawIn, fadeIn, short, ticks } from "@explore/kit-core";
  import { Glide } from "@explore/kit-core/ui";
  import type { Blend } from "./moment.ts";
  import { textWidth } from "./labels.svelte.ts";
  import { differs, rangeOf, SAMPLES, seriesOf } from "./series.ts";

  /**
   * The time graph under the scene, sharing its clock: each line drawn up to
   * the moment shown, with a cursor there. Its scale comes from the whole run
   * and stays put while the line draws; a new run glides it to its new range.
   */
  interface Line {
    of: string;
    name: string;
    tone: string;
  }
  let {
    lines,
    unit,
    main,
    ghost,
    version,
    until,
    t,
    box,
    ahead,
    delay,
    level,
    marks = [],
    ghostWhole = false,
  }: {
    lines: Line[];
    unit: string;
    main: Blend;
    ghost?: Blend | undefined;
    version: number;
    until: number;
    t: number;
    box: { l: number; r: number; t: number; b: number };
    ahead: boolean;
    delay: (beat: number) => number;
    /** Beside a scene, heights can share its vertical scale: 0 at `base` px, `k` px per unit, so each line runs level with its body. */
    level?: { base: number; k: number } | undefined;
    /** Moments (at) or levels (value) marked on the graph, e.g. the learner's guess. */
    marks?: { at?: number | undefined; value?: number | undefined; label?: string | undefined }[];
    /** The ghost is a picture of a whole run (path 'ahead'): its line is drawn whole, not up to now. */
    ghostWhole?: boolean;
  } = $props();

  const now = $derived(Math.min(until, Math.max(0, t)));
  // Sampled once per run (not per frame); blended while a run glides into the next.
  const sampled = $derived.by(() => {
    void version;
    return lines.map((l) => ({
      ...l,
      shown: seriesOf(main.shown, l.of, until),
      from: main.from ? seriesOf(main.from, l.of, until) : undefined,
      ghost: ghost ? seriesOf(ghost.shown, l.of, until) : undefined,
    }));
  });
  // A level mark (a guessed speed) widens the range to show it; the range glides, so it never jumps.
  const target = $derived.by(() => {
    const r = rangeOf(sampled.flatMap((s) => [s.shown, ...(s.ghost ? [s.ghost] : [])]));
    const vals = marks.flatMap((mk) => (mk.value === undefined ? [] : [mk.value]));
    return { lo: Math.min(r.lo, ...vals), hi: Math.max(r.hi, ...vals.map((v) => v + (r.hi - r.lo) * 0.08)) };
  });
  // A ghost line that would only sit on top of the real one is left out.
  const ghostShown = $derived(sampled.map((s) => Boolean(s.ghost && differs(s.ghost, s.shown, target.hi - target.lo))));

  const glide = new Glide(480);
  let first = true;
  $effect(() => {
    const r = target;
    glide.to({ lo: r.lo, hi: r.hi }, !first);
    first = false;
  });
  $effect(() => () => glide.destroy());

  // The axis follows the scene's when it can: a baseline with room for its numbers below, and a positive range above.
  const levelled = $derived(level && level.base <= box.b - 18 && level.base - (box.t + 24) > 40 ? level : undefined);
  const left = $derived(box.l + Math.max(34, textWidth(unit, 11, 400) + 12));
  const right = $derived(box.r - 8);
  // The key runs across the top, or one line each when the graph is too narrow for that.
  const stacked = $derived(lines.length > 1 && (box.r - box.l - 50) / lines.length < Math.max(...lines.map((l) => textWidth(l.name, 11.5, 500))) + 34);
  const keyY = (i: number) => box.t + 9 + (stacked ? i * 17 : 0);
  const top = $derived(box.t + 24 + (stacked ? (lines.length - 1) * 17 : 0));
  const bottom = $derived(levelled ? levelled.base : box.b - 18);
  const lo = $derived(levelled ? 0 : (glide.current.lo ?? target.lo));
  const hi = $derived(levelled ? (levelled.base - top) / levelled.k : (glide.current.hi ?? target.hi));
  const X = (time: number) => left + ((right - left) * time) / until;
  const yTicks = $derived(ticks([lo, hi], 3).filter((v) => v >= lo - 1e-9 && v <= hi + 1e-9));
  const Y = (v: number) => bottom - ((bottom - top) * (v - lo)) / (hi - lo || 1);
  const xTicks = $derived(ticks([0, until], Math.max(3, Math.floor((right - left) / 70))));
  // A mark's label sits on top of its line like a flag, centred but kept inside the graph, so it slides with the guess and never jumps sides.
  const flags = $derived(
    marks.flatMap((mk) => {
      if (mk.at === undefined) return [];
      const x = X(Math.min(until, Math.max(0, mk.at)));
      const half = mk.label ? textWidth(mk.label, 11.5, 600) / 2 : 0;
      return [{ x, label: mk.label, lx: Math.min(right - half, Math.max(left + half, x)) }];
    }),
  );
  // A level runs across, labelled above its right end.
  const levels = $derived(marks.flatMap((mk) => (mk.value === undefined ? [] : [{ y: Math.min(bottom, Math.max(top, Y(mk.value))), label: mk.label }])));

  function pathOf(vals: Float64Array, from: Float64Array | undefined, mix: number, t0: number, t1: number): string {
    let d = "";
    const k0 = Math.floor((t0 / until) * SAMPLES);
    const k1 = Math.ceil((t1 / until) * SAMPLES);
    const at = (k: number) => (from && mix < 1 ? from[k]! + (vals[k]! - from[k]!) * mix : vals[k]!);
    for (let k = Math.max(0, k0); k <= Math.min(SAMPLES, k1); k++) {
      const time = Math.min(t1, Math.max(t0, (until * k) / SAMPLES));
      const v = at(k);
      if (!Number.isFinite(v)) continue;
      d += `${d ? "L" : "M"}${X(time).toFixed(1)},${Y(v).toFixed(1)}`;
    }
    return d;
  }
</script>

<g class="graph" data-part="graph">
  <g use:fadeIn={{ delay: delay(BEAT.frame) }}>
    {#each yTicks as v (v)}
      <line class="grid" x1={left} x2={right} y1={Y(v)} y2={Y(v)} />
      <text class="num tick" x={left - 6} y={Y(v)} dy="0.35em" text-anchor="end">{short(v, 2)}</text>
    {/each}
    {#each xTicks as v (v)}
      <text class="num tick" x={X(v)} y={bottom + 13} text-anchor="middle">{short(v, 1)}{v === xTicks.at(-1) ? " s" : ""}</text>
    {/each}
  </g>
  <line class="axis" x1={left} x2={right} y1={bottom} y2={bottom} use:drawIn={{ delay: delay(BEAT.frame), duration: 500 }} />
  <line class="axis" x1={left} x2={left} y1={top} y2={bottom} use:drawIn={{ delay: delay(BEAT.frame), duration: 500 }} />

  {#each sampled as s, i (s.of)}
    {#if s.ghost && ghostShown[i]}<path class="line ghost" d={pathOf(s.ghost, undefined, 1, 0, ghostWhole ? until : now)} />{/if}
    {#if ahead}<path class="line rest t-{s.tone}" d={pathOf(s.shown, s.from, main.mix, now, until)} />{/if}
    <path class="line t-{s.tone}" d={pathOf(s.shown, s.from, main.mix, 0, now)} />
  {/each}
  <line class="cursor" x1={X(now)} x2={X(now)} y1={top - 4} y2={bottom} />
  {#each levels as lv, i (i)}
    <g class="mark" use:fadeIn={{ delay: delay(BEAT.label) }}>
      <line x1={left} x2={right} y1={lv.y} y2={lv.y} />
      {#if lv.label}<text x={right - 2} y={lv.y - top < 16 ? lv.y + 9 : lv.y - 8} dy="0.35em" text-anchor="end">{lv.label}</text>{/if}
    </g>
  {/each}
  {#each flags as f, i (i)}
    <g class="mark" use:fadeIn={{ delay: delay(BEAT.label) }}>
      <line x1={f.x} x2={f.x} y1={top + (f.label ? 14 : -4)} y2={bottom} />
      {#if f.label}<text x={f.lx} y={top + 4} dy="0.35em" text-anchor="middle">{f.label}</text>{/if}
    </g>
  {/each}

  <g class="legend" use:fadeIn={{ delay: delay(BEAT.label) }}>
    <text class="num unit" x={left - 6} y={box.t + 9} dy="0.35em" text-anchor="end">{unit}</text>
    {#each sampled as s, i (s.of)}
      {@const x = left + 6 + (stacked ? 0 : i * ((right - left) / Math.max(1, sampled.length)))}
      <line class="swatch t-{s.tone}" x1={x} x2={x + 12} y1={keyY(i)} y2={keyY(i)} />
      <text class="key" x={x + 17} y={keyY(i)} dy="0.35em">{s.name}</text>
    {/each}
  </g>
</g>

<style>
  .grid { stroke: var(--exa-grid); stroke-width: 1; }
  .axis { stroke: var(--exa-axis); stroke-width: var(--exa-stroke-1); stroke-linecap: round; }
  .tick, .unit { font-size: 11px; fill: var(--exa-muted); font-family: var(--exa-f-num); font-variant-numeric: tabular-nums; }
  .line { fill: none; stroke: var(--tone); stroke-width: var(--exa-stroke-2); stroke-linecap: round; stroke-linejoin: round; }
  .line.rest { stroke-dasharray: 4 4; opacity: 0.55; }
  .line.ghost { stroke: var(--exa-muted); stroke-dasharray: 4 4; stroke-width: 1.5; }
  .cursor { stroke: var(--exa-muted); stroke-width: 1; stroke-dasharray: 2 3; }
  .mark line { stroke: var(--exa-accent); stroke-width: 1.5; stroke-dasharray: 4 4; stroke-linecap: round; }
  .mark text { font-size: 11.5px; font-weight: 600; fill: var(--exa-accent); font-family: var(--exa-f-ui); paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; }
  .swatch { stroke: var(--tone); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  .key { font-size: 11.5px; font-weight: 500; fill: var(--exa-body); font-family: var(--exa-f-ui); }
</style>
