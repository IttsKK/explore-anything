<script lang="ts">
  /**
   * A page of the app (gallery or demo) in a window of exactly `width`×`height`,
   * scaled down to fit the space it's given, like a device preview.
   */
  import type { Mark } from "./api.ts";
  import Marker from "./Marker.svelte";

  let {
    src,
    width,
    height,
    frame = $bindable(),
    marking = false,
    mark,
    pins = [],
    onpick,
    oncancel,
  }: { src: string; width: number; height: number; frame?: HTMLIFrameElement; marking?: boolean; mark?: Mark | undefined; pins?: Mark[]; onpick: (m: Mark) => void; oncancel: () => void } = $props();

  let boxW = $state(0);
  // Hidden until the page has drawn, so a dark studio doesn't flash a blank white window.
  let shown = $state(false);
  /** Shows the window once its page has mounted something (or after a few seconds regardless). */
  function reveal(e: Event) {
    const f = e.currentTarget as HTMLIFrameElement;
    const start = performance.now();
    const check = () => {
      const app = f.contentDocument?.getElementById("app");
      if ((app && app.childElementCount > 0) || performance.now() - start > 4000 || !f.contentDocument) shown = true;
      else setTimeout(check, 60);
    };
    check();
  }
  $effect.pre(() => {
    void src;
    shown = false;
  });
  let boxH = $state(0);
  // Embedded pages (&embed) fill their frame, so the window is exactly width×height.
  const scale = $derived(Math.min(1, boxW / width, boxH / height) || 1);
</script>

<div class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}>
  <div class="device" style:width="{width * scale}px" style:height="{height * scale}px">
    {#key src}
      <iframe bind:this={frame} {src} class:shown onload={reveal} title="Preview" style:width="{width}px" style:height="{height}px" style:transform="scale({scale})"></iframe>
    {/key}
    <Marker {frame} {scale} {marking} {mark} {pins} {onpick} {oncancel} />
  </div>
  {#if scale < 1}<span class="zoom">{Math.round(scale * 100)}%</span>{/if}
</div>

<style>
  .box { position: relative; flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; }
  .device { position: relative; border-radius: 14px; overflow: hidden; box-shadow: 0 0 0 1px var(--exa-rule), var(--exa-shadow); }
  .device { background: var(--exa-stock); }
  iframe { border: 0; display: block; transform-origin: 0 0; opacity: 0; transition: opacity 0.2s var(--exa-ease, ease); }
  iframe.shown { opacity: 1; }
  .zoom { position: absolute; right: 8px; bottom: 6px; font-size: 11px; color: var(--exa-muted); font-variant-numeric: tabular-nums; }
</style>
