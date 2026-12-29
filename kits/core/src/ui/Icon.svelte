<script lang="ts">
  import { iconStrokes } from "./icons.svelte.ts";

  /**
   * One offline icon (see icons/index.ts), centred on x, y and `size` px across, in the
   * colour of `currentColor` (set `color`, or a CSS var). Strokes keep the stage's px
   * weights at any size: 2px normally, `fine` 1.25, `bold` 2.75, heavier parts a touch more.
   * An unknown name draws nothing.
   */
  interface Props {
    name: string;
    x: number;
    y: number;
    size: number;
    weight?: "fine" | "normal" | "bold";
    angle?: number;
    /** Tags the strokes for a beat's flow dots and the label placer: optional. */
    class?: string;
  }
  let { name, x, y, size, weight = "normal", angle = 0, class: cls = "" }: Props = $props();

  const strokes = $derived(iconStrokes(name));
  const k = $derived(size / 24);
  const px = $derived(weight === "fine" ? 1.25 : weight === "bold" ? 2.75 : 2);
  const [main, heavy] = $derived(strokes === undefined ? ["", ""] : typeof strokes === "string" ? [strokes, ""] : strokes);
</script>

{#if strokes !== undefined && k > 0}
  <g class="exa-icon {cls}" transform="translate({x.toFixed(2)} {y.toFixed(2)}){angle ? ` rotate(${angle.toFixed(2)})` : ''} scale({k.toFixed(4)}) translate(-12 -12)">
    <path d={main} stroke-width={(px / k).toFixed(3)} />
    {#if heavy}<path d={heavy} stroke-width={((px * 4) / 3 / k).toFixed(3)} />{/if}
  </g>
{/if}

<style>
  .exa-icon path {
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
