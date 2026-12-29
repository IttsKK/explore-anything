<script lang="ts">
  import { clamp, fmt, type ComponentProps } from "@explore/kit-core";
  import { snapTo } from "../shared/snap.ts";
  import Stage from "../shared/jsx/Stage.svelte";
  import { NumberlineScene } from "./scene.ts";
  import type { NumberlineDisplay, NumberlineState } from "./spec.ts";

  let { state, display, ctx }: ComponentProps<NumberlineState, NumberlineDisplay> = $props();

  $effect(() => {
    const values: Record<string, number> = {};
    for (const m of state.markers) values[`markers.${m.id}.value`] = m.value;
    if (state.answer) values.answer = state.answer.value;
    ctx.publish(values);
  });

  $effect(() =>
    ctx.onAction("reveal", async () => {
      ctx.change({ revealed: true });
      await new Promise((r) => setTimeout(r, 800));
    }),
  );

  const place = (v: number) => clamp(snapTo(v, display.snap), state.range[0], state.range[1]);

  function moveMarker(id: string, v: number) {
    ctx.change({ markers: state.markers.map((m) => (m.id === id ? { ...m, value: place(v) } : m)) });
  }
  function settleMarker(id: string) {
    const m = state.markers.find((q) => q.id === id);
    if (m) ctx.change({ markers: state.markers }, `Moved ${m.label ?? m.id} to ${fmt(m.value)}.`);
  }
</script>

<Stage
  label="Number line"
  model={{ state, display }}
  create={(el) => new NumberlineScene(el, { drag: moveMarker, release: settleMarker }, ctx.enterDelay)}
/>
