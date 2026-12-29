<script lang="ts">
  import { fmt, short, type ComponentProps } from "@explore/kit-core";
  import { snapTo } from "../shared/snap.ts";
  import Stage from "../shared/jsx/Stage.svelte";
  import { measure } from "./measure.ts";
  import { VectorsScene } from "./scene.ts";
  import type { VectorsDisplay, VectorsState } from "./spec.ts";

  let { state, display, ctx }: ComponentProps<VectorsState, VectorsDisplay> = $props();

  const values = $derived(measure(state));
  $effect(() => ctx.publish(values));

  const snap = (v: number) => snapTo(v, display.snap);

  function drag(id: string, tipX: number, tipY: number) {
    ctx.change({
      vectors: state.vectors.map((v) => {
        if (v.id !== id) return v;
        const [fx, fy] = v.from ?? [0, 0];
        return { ...v, x: snap(tipX - fx), y: snap(tipY - fy) };
      }),
    });
  }

  function release(id: string) {
    const v = state.vectors.find((q) => q.id === id);
    if (!v) return;
    const len = values[`vectors.${id}.length`] ?? 0;
    ctx.change({ vectors: state.vectors }, `Dragged ${v.label ?? v.id} to (${short(v.x)}, ${short(v.y)}); length ${fmt(len)}.`);
  }

  function basis(which: "i" | "j", x: number, y: number) {
    const m = state.matrix!;
    ctx.change({ matrix: which === "i" ? { ...m, a: snap(x), c: snap(y) } : { ...m, b: snap(x), d: snap(y) } });
  }

  function basisRelease() {
    const m = state.matrix!;
    ctx.change({ matrix: m }, `Set the matrix to [[${short(m.a)}, ${short(m.b)}], [${short(m.c)}, ${short(m.d)}]]; determinant ${fmt(values["matrix.det"] ?? 0)}.`);
  }
</script>

<Stage
  label="Vectors"
  model={{ state, display }}
  create={(el) => new VectorsScene(el, { drag, release, basis, basisRelease }, ctx.enterDelay, display.axisNumbers)}
/>
