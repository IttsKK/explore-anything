import type { KitUI } from "@explore/kit-core";
import manifest from "./manifest.ts";
import SceneView from "./scene/View.svelte";

const ui: KitUI = {
  manifest,
  views: { scene: SceneView },
};

export default ui;
