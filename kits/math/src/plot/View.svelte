<script lang="ts">
  import { clamp, fmt, type ComponentProps } from "@explore/kit-core";
  import { Slider } from "@explore/kit-core/ui";
  import Stage from "../shared/jsx/Stage.svelte";
  import { areaValue } from "./areas.ts";
  import { bindFunctions, limitToDomains, resolvePoints, sliderParams } from "./math.ts";
  import { PlotScene } from "./scene.ts";
  import type { PlotDisplay, PlotState } from "./spec.ts";

  let { state, display, ctx }: ComponentProps<PlotState, PlotDisplay> = $props();

  const fns = $derived(bindFunctions(state));
  const points = $derived(resolvePoints(state, fns));
  const params = $derived(Object.entries(state.params));
  // A param a lesson value or formula drives has its control elsewhere: don't offer a second slider.
  const sliders = $derived(sliderParams(params, (path) => ctx.isLive(path)));

  $effect(() => {
    const values: Record<string, number> = {};
    for (const [name, p] of params) values[`params.${name}`] = p.value;
    for (const p of points) {
      values[`points.${p.id}.x`] = p.x;
      values[`points.${p.id}.y`] = p.y;
      if (p.slope !== undefined) values[`points.${p.id}.slope`] = p.slope;
    }
    const pieces = limitToDomains(state, fns);
    state.areas.forEach((a, i) => {
      const v = areaValue(a, state, pieces);
      if (v !== undefined && Number.isFinite(v)) values[`areas.${i}.value`] = v;
    });
    ctx.publish(values);
  });

  function setParam(name: string, value: number, settled: boolean) {
    const p = state.params[name]!;
    ctx.change({ params: { ...state.params, [name]: { ...p, value } } }, settled ? `Set ${p.label ?? name} to ${fmt(value)}.` : undefined);
  }

  function movePoint(id: string, x: number, y: number) {
    const next = state.points.map((p) => {
      if (p.id !== id) return p;
      const cx = clamp(x, state.xRange[0], state.xRange[1]);
      return p.on !== undefined ? { ...p, x: cx } : { ...p, x: cx, y: clamp(y, state.yRange[0], state.yRange[1]) };
    });
    ctx.change({ points: next });
  }

  function settlePoint(id: string) {
    const p = points.find((q) => q.id === id);
    if (!p) return;
    const slopeText = p.slope !== undefined ? `; slope ${fmt(p.slope)}` : "";
    ctx.change({ points: state.points }, `Dragged ${p.label || p.id} to (${fmt(p.x)}, ${fmt(p.y)})${slopeText}.`);
  }
</script>

<div class="plot">
  <Stage
    label="Graph"
    model={{ state, display }}
    create={(el) => new PlotScene(el, { drag: movePoint, release: settlePoint }, ctx.enterDelay)}
  />
  {#if display.sliders && sliders.length}
    <div class="sliders">
      {#each sliders as [name, p] (name)}
        <Slider label={p.label ?? name} value={p.value} min={p.min} max={p.max} step={p.step} onchange={(v, settled) => setParam(name, v, settled)} />
      {/each}
    </div>
  {/if}
</div>

<style>
  .plot { display: flex; flex-direction: column; height: 100%; gap: 6px; }
  .sliders { display: flex; flex-wrap: wrap; gap: 6px 24px; padding: 2px 4px 0; }
  .sliders > :global(*) { flex: 1 1 220px; }
</style>
