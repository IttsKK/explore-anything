import type { KitUI } from "@explore/kit-core";
import { checkScene } from "./live/check.ts";
import LiveView from "./live/View.svelte";
import manifest from "./manifest.ts";

const ui: KitUI = {
  manifest,
  views: { live: LiveView },
  checks: { live: checkScene },
};

export default ui;
