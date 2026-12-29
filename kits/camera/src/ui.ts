import type { KitUI } from "@explore/kit-core";
import manifest from "./manifest.ts";
import OpticsView from "./optics/View.svelte";
import PhotoView from "./photo/View.svelte";

const ui: KitUI = {
  manifest,
  views: { photo: PhotoView, optics: OpticsView },
};

export default ui;
