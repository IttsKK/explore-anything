<script lang="ts">
  import { floorHeight, layout, type Spacing } from "../layout/responsive.ts";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";
  import ItemFrame from "./ItemFrame.svelte";

  /** The stage's panel already pads its contents, and sets how wide they go. */
  const INSIDE: Spacing = { pad: 0, top: 0, max: Infinity };

  /**
   * `available` is the visible height of the visual area, so a short layout can fill it.
   * `floor` (out) is the least height the items need, rows at their legible floor: the stage grows to it when it can.
   * `wish` (out) is what a lone item with a shape of its own would like, for a stage free to grow.
   */
  let { rt, available = 0, floor = $bindable(0), wish = $bindable(0) }: { rt: WorkspaceRuntime; available?: number; floor?: number; wish?: number } = $props();
  let width = $state(0);

  const items = $derived(rt.stage.items);
  const boxes = $derived(items.map((i) => ({ id: i.id, region: i.region, minWidth: rt.registry.has(i.kind) ? rt.registry.get(i.kind).spec.minWidth : 0 })));
  const result = $derived(layout(boxes, width, available, INSIDE));
  $effect(() => {
    floor = width > 0 ? floorHeight(boxes, width, INSIDE) : 0;
    const only = items.length === 1 && rt.registry.has(items[0]!.kind) ? rt.registry.get(items[0]!.kind).spec.aspect : undefined;
    wish = only ? Math.round(width * only) : 0;
  });
  const boxOf = (id: string) => result.boxes.find((b) => b.id === id)!;

  // Components glide when the step changes, but follow the window exactly while it's resized.
  // Set before the DOM updates (effect.pre), so even the first frame of a resize doesn't glide.
  let resizing = $state(false);
  let settled: ReturnType<typeof setTimeout> | undefined;
  $effect.pre(() => {
    void width;
    void available;
    resizing = true;
    clearTimeout(settled);
    settled = setTimeout(() => (resizing = false), 200);
    return () => clearTimeout(settled);
  });
</script>

<div class="grid" class:resizing bind:clientWidth={width} style:height="{result.height}px">
  {#if width > 0}
    {#each items as item (item.id)}
      <ItemFrame {rt} {item} box={boxOf(item.id)} />
    {/each}
  {/if}
</div>

<style>
  .grid { position: relative; width: 100%; flex: none; }
  .resizing :global(.frame) { transition: none; }
</style>
