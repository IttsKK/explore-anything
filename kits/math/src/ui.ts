import type { KitUI } from "@explore/kit-core";
import GeometryView from "./geometry/View.svelte";
import manifest from "./manifest.ts";
import MarketView from "./market/View.svelte";
import NumberlineView from "./numberline/View.svelte";
import PlotView from "./plot/View.svelte";
import VectorsView from "./vectors/View.svelte";

const ui: KitUI = {
  manifest,
  views: { plot: PlotView, market: MarketView, geometry: GeometryView, numberline: NumberlineView, vectors: VectorsView },
};

export default ui;
