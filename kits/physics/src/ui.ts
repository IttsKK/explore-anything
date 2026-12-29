import type { KitUI } from "@explore/kit-core";
import manifest from "./manifest.ts";
import WorldView from "./world/View.svelte";

const ui: KitUI = {
  manifest,
  views: { world: WorldView },
};

export default ui;
