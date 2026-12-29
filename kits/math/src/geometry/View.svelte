<script lang="ts">
  import { fmt, type ComponentProps } from "@explore/kit-core";
  import { snapTo as round } from "../shared/snap.ts";
  import Stage from "../shared/jsx/Stage.svelte";
  import { measure } from "./measure.ts";
  import { GeometryScene } from "./scene.ts";
  import type { GeometryDisplay, GeometryState } from "./spec.ts";

  let { state, display, ctx }: ComponentProps<GeometryState, GeometryDisplay> = $props();

  const values = $derived(measure(state));
  $effect(() => ctx.publish(values));

  function drag(id: string, x: number, y: number) {
    const s = display.snap;
    ctx.change({ points: state.points.map((p) => (p.id === id ? { ...p, x: round(x, s), y: round(y, s) } : p)) });
  }

  function release(id: string) {
    const p = state.points.find((q) => q.id === id);
    if (!p) return;
    const related = Object.entries(values)
      .filter(([k]) => !k.startsWith("points.") && k.includes(id) && !k.endsWith(".radians"))
      .map(([k, v]) => `${k.split(".")[1]} ${fmt(v, k.startsWith("angles") ? 1 : 2)}${k.startsWith("angles") ? "°" : ""}`);
    const extra = related.length ? `; ${related.join(", ")}` : "";
    ctx.change({ points: state.points }, `Dragged ${p.label ?? p.id} to (${fmt(p.x)}, ${fmt(p.y)})${extra}.`);
  }
</script>

<Stage
  label="Geometry"
  model={{ state, display }}
  create={(el) => new GeometryScene(el, { drag, release }, ctx.enterDelay, display.axisNumbers)}
/>
