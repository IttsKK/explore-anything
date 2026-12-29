import type { KitUI } from "@explore/kit-core";
import manifest from "./manifest.ts";
import ChartView from "./chart/View.svelte";
import SequenceView from "./sequence/View.svelte";
import DistributionView from "./distribution/View.svelte";

const ui: KitUI = {
  manifest,
  views: { chart: ChartView, sequence: SequenceView, distribution: DistributionView },
};

export default ui;
