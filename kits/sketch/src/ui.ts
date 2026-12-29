import type { KitUI } from "@explore/kit-core";
import manifest from "./manifest.ts";
import DrawingView from "./drawing/View.svelte";

const ui: KitUI = {
  manifest,
  views: { drawing: DrawingView },
};

export default ui;
