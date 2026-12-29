import type { KitUI } from "@explore/kit-core";
import GuideView from "./guide/View.svelte";
import DrillView from "./drill/View.svelte";
import LookView from "./look/View.svelte";
import manifest from "./manifest.ts";

const ui: KitUI = { manifest, views: { guide: GuideView, drill: DrillView, look: LookView } };

export default ui;
