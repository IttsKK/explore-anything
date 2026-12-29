<script lang="ts">
  import type { Mark } from "./api.ts";
  import { describe, describeArea, round, scrollOf } from "./marking.ts";

  /**
   * Lies over a preview frame. While marking: hovering outlines the part under the pointer,
   * a click picks it, a drag outlines an area, Esc stops. Otherwise it shows the mark it's
   * given (a note's, opened again), scrolling the page back to where it was, and outlines
   * `pins`: the marks of the notes on what's on screen, numbered as the notes panel lists them.
   * Coordinates are the page's own CSS pixels, so they hold at any zoom.
   */
  let {
    frame,
    scale,
    marking,
    mark,
    pins = [],
    onpick,
    oncancel,
  }: { frame: HTMLIFrameElement | undefined; scale: number; marking: boolean; mark: Mark | undefined; pins?: Mark[]; onpick: (m: Mark) => void; oncancel: () => void } = $props();

  let layer = $state<HTMLDivElement>();
  let hover = $state<{ x: number; y: number; w: number; h: number; what: string }>();
  let start: { x: number; y: number } | undefined;
  let drag = $state<{ x: number; y: number; w: number; h: number }>();

  const doc = () => frame?.contentDocument ?? undefined;
  /** The pointer, in the page's pixels. */
  function at(e: PointerEvent) {
    const b = layer!.getBoundingClientRect();
    return { x: (e.clientX - b.left) / scale, y: (e.clientY - b.top) / scale };
  }
  function under(p: { x: number; y: number }) {
    const el = doc()?.elementFromPoint(p.x, p.y);
    if (!el || el === doc()?.documentElement || el === doc()?.body) return undefined;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, what: describe(el) };
  }

  function move(e: PointerEvent) {
    const p = at(e);
    if (start) {
      drag = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
      hover = undefined;
    } else hover = under(p);
  }
  function down(e: PointerEvent) {
    start = at(e);
    layer!.setPointerCapture(e.pointerId);
  }
  function up(e: PointerEvent) {
    const d = doc();
    const p = at(e);
    const box = drag;
    start = undefined;
    drag = undefined;
    if (!d) return;
    if (box && box.w > 6 && box.h > 6) onpick({ ...round(box), scroll: scrollOf(d), what: describeArea(d, box) });
    else {
      const hit = under(p);
      if (hit) onpick({ ...round(hit), scroll: scrollOf(d), what: hit.what });
    }
    hover = undefined;
  }

  // Words on a visual never take the mouse (style.md), so the browser's hit test skips them.
  // While marking, everything takes it, so a label can be picked like anything else.
  $effect(() => {
    const d = doc();
    if (!marking || !d) return;
    const style = d.createElement("style");
    style.textContent = "* { pointer-events: auto !important; }";
    d.head.append(style);
    return () => style.remove();
  });

  // Opening a note's mark again: bring the page back to where it was scrolled.
  $effect(() => {
    const d = doc();
    if (!mark || marking || !d?.scrollingElement || mark.scroll === undefined) return;
    if (Math.abs(d.scrollingElement.scrollTop - mark.scroll) > 4) d.scrollingElement.scrollTo({ top: mark.scroll });
  });

  const box = (r: { x: number; y: number; w: number; h: number }) => `left:${r.x * scale}px;top:${r.y * scale}px;width:${r.w * scale}px;height:${r.h * scale}px`;
</script>

<svelte:window onkeydown={(e) => marking && e.key === "Escape" && oncancel()} />

<div
  bind:this={layer}
  class="layer"
  class:marking
  role="presentation"
  onpointermove={marking ? move : undefined}
  onpointerdown={marking ? down : undefined}
  onpointerup={marking ? up : undefined}
  onpointerleave={() => (hover = undefined)}
>
  {#if hover}<div class="hover" class:below={hover.y * scale < 24} style={box(hover)}><span>{hover.what}</span></div>{/if}
  {#if drag}<div class="drag" style={box(drag)}></div>{/if}
  {#if !marking}
    {#each pins as pin, i (i)}<div class="pin" class:dim={mark} style={box(pin)}><span>{i + 1}</span></div>{/each}
  {/if}
  {#if mark && !drag}<div class="mark" style={box(mark)}></div>{/if}
</div>

<style>
  .layer { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .layer.marking { pointer-events: auto; cursor: crosshair; }
  .hover, .drag, .mark { position: absolute; box-sizing: border-box; border-radius: 6px; }
  .hover { outline: 1.5px dashed var(--exa-accent); background: color-mix(in srgb, var(--exa-accent) 6%, transparent); }
  .hover span {
    position: absolute; left: 0; bottom: calc(100% + 4px); max-width: 320px; padding: 2px 7px; border-radius: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    background: var(--exa-text); color: var(--exa-surface); font-size: 11px; line-height: 1.5;
  }
  .hover.below span { bottom: auto; top: calc(100% + 4px); }
  .drag { outline: 1.5px dashed var(--exa-accent); background: color-mix(in srgb, var(--exa-accent) 10%, transparent); }
  .pin { position: absolute; box-sizing: border-box; border-radius: 6px; outline: 1.5px dashed color-mix(in srgb, var(--exa-accent) 70%, transparent); outline-offset: 2px; }
  .pin span {
    position: absolute; top: -9px; left: -9px; min-width: 16px; height: 16px; padding: 0 4px; box-sizing: border-box; border-radius: 8px;
    background: var(--exa-accent); color: var(--exa-surface); font-size: 10.5px; font-weight: 600; line-height: 16px; text-align: center;
  }
  .pin.dim { opacity: 0.35; }
  .mark { outline: 2.5px solid var(--exa-accent); outline-offset: 2px; box-shadow: 0 0 0 9999px color-mix(in srgb, var(--exa-text) 10%, transparent); }
</style>
