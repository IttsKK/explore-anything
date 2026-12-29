import type { KitUI } from "@explore/kit-core";
import manifest from "./spec.ts";
import View from "./View.svelte";

/** Prototype visuals for concept review. Loaded in development only (app/src/kits.ts). */
const ui: KitUI = { manifest, views: { frame: View } };

export default ui;
