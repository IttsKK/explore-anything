<script lang="ts">
  import { clamp, fmt, type ComponentProps } from "@explore/kit-core";
  import { Slider } from "@explore/kit-core/ui";
  import Stage from "../shared/jsx/Stage.svelte";
  import { sliderParams } from "../plot/math.ts";
  import { PlotScene } from "../plot/scene.ts";
  import { bindMarket, marketPlot, outcome, properties } from "./model.ts";
  import type { MarketDisplay, MarketState } from "./spec.ts";

  /** The market is drawn by the function plot: the same look, labels, glides and checks. */
  let { state, display, ctx }: ComponentProps<MarketState, MarketDisplay> = $props();

  const result = $derived(outcome(state, bindMarket(state)));
  const model = $derived({ state: marketPlot(state, result), display: { ...display, sliders: false, equalAxes: false } });
  const params = $derived(Object.entries(state.params));
  // A value a lesson value or formula drives has its control elsewhere: don't offer a second slider.
  const sliders = $derived(display.sliders ? sliderParams(params, (path) => ctx.isLive(path)) : []);
  const ceilingSlider = $derived(display.sliders && state.ceiling !== undefined && !ctx.isLive("ceiling"));
  const [p0, p1] = $derived(state.yRange);

  $effect(() => ctx.publish(properties(result)));

  function setParam(name: string, value: number, settled: boolean) {
    const p = state.params[name]!;
    ctx.change({ params: { ...state.params, [name]: { ...p, value } } }, settled ? `Set ${p.label ?? name} to ${fmt(value)}.` : undefined);
  }

  function setCeiling(value: number, settled: boolean) {
    const c = clamp(value, p0, p1);
    const o = settled ? outcome({ ...state, ceiling: c }, bindMarket(state)) : undefined;
    const effect = o?.binding ? `: it binds, a shortage of ${fmt(o.shortage)}` : ": it doesn't bind";
    ctx.change({ ceiling: c }, o ? `Set the price ceiling to ${fmt(c)}${effect}.` : undefined);
  }
</script>

<div class="market">
  <Stage label="Supply and demand graph" {model} create={(el) => new PlotScene(el, { drag: () => {}, release: () => {} }, ctx.enterDelay)} />
  {#if sliders.length || ceilingSlider}
    <div class="sliders">
      {#if ceilingSlider}
        <Slider label={state.ceilingLabel} value={state.ceiling!} min={p0} max={p1} step={(p1 - p0) / 200} onchange={setCeiling} />
      {/if}
      {#each sliders as [name, p] (name)}
        <Slider label={p.label ?? name} value={p.value} min={p.min} max={p.max} step={p.step} onchange={(v, settled) => setParam(name, v, settled)} />
      {/each}
    </div>
  {/if}
</div>

<style>
  .market { display: flex; flex-direction: column; height: 100%; gap: 6px; }
  .sliders { display: flex; flex-wrap: wrap; gap: 6px 24px; padding: 2px 4px 0; }
  .sliders > :global(*) { flex: 1 1 220px; }
</style>
