<script lang="ts">
  import { fadeIn, type ComponentProps, type Point } from "@explore/kit-core";
  import { Glide } from "@explore/kit-core/ui";
  import { untrack } from "svelte";
  import { fitFrame } from "./fit.ts";
  import Grid from "./Grid.svelte";
  import Handle from "./Handle.svelte";
  import Details from "./Details.svelte";
  import { COMPACT_HEIGHT, floatHeight, floatSpot, hotspots, isCompact, litParts, roomyHeight } from "./details.ts";
  import { firstDelay, laterDelay } from "./enter.ts";
  import { placeAll } from "./labels.ts";
  import { invert, apply } from "./matrix.ts";
  import { measure } from "./measure.ts";
  import { Morphs } from "./morph.svelte.ts";
  import { partsOfKey, changed, showShapes, stepTargets } from "./numbers.ts";
  import { buildScene, type HandleItem, type Item } from "./scene.ts";
  import { Settle } from "./settle.svelte.ts";
  import Shape from "./Shape.svelte";
  import type { DrawingDisplay, DrawingState } from "./spec.ts";
  import { bandsFor, fadingKeys, handleDrag, movingKeys, pathTargets, published } from "./view.ts";

  let { state: s, display, ctx }: ComponentProps<DrawingState, DrawingDisplay> = $props();

  let w = $state(0);
  let h = $state(0);
  // The note sits under the drawing, wrapping onto as many lines (up to 3) as the panel needs.
  const noteLines = $derived(s.note ? Math.min(3, Math.ceil((measure(s.note, 12, false) * 1.1) / Math.max(1, w - 32))) : 0);
  const NOTE = $derived(noteLines ? 7 + 15 * noteLines : 0);
  // Parts to explore: their buttons and words sit between the drawing and the note.
  const details = $derived(s.details ?? []);
  let detailsH = $state(0);
  // Roomy: the words sit under the drawing, in a spot as tall as the longest. Compact (a phone, a short
  // panel): one row of names, and the open part's words float over the side of the drawing away from it.
  const roomy = $derived(roomyHeight(details, w, measure));
  const compact = $derived(details.length > 0 && w > 0 && isCompact(h, NOTE, roomy));
  const DETAILS = $derived(!details.length ? 0 : compact ? COMPACT_HEIGHT : detailsH || roomy);
  let open = $state(-1);
  let pointed = $state(-1);
  // A step that changes the parts closes one that's gone; the same part stays open across steps.
  let openTitle: string | undefined;
  $effect(() => {
    const i = openTitle === undefined ? -1 : details.findIndex((d) => d.title === openTitle);
    open = i;
    if (i < 0) openTitle = undefined;
    if (pointed >= details.length) pointed = -1;
  });
  function toggle(i: number) {
    const d = details[i];
    if (!d) return;
    if (open === i) {
      open = -1;
      openTitle = undefined;
      return;
    }
    open = i;
    openTitle = d.title;
    ctx.record(`Opened "${d.title}" on the drawing`, { detail: d.title });
  }
  const openDetail = $derived(details[open]);
  let scrolledEnd = $state(false);
  $effect(() => {
    void open;
    scrolledEnd = false;
  });
  // Compact: the open part's spot, clear of the part; a card reaching over the names or the note hides them meanwhile.
  const floating = $derived.by(() => {
    if (!compact || !openDetail || !w || !h) return undefined;
    const box = h - NOTE - DETAILS;
    const sp = spots.find((x) => x.index === open);
    const at = floatSpot({ w, h: box, under: NOTE + DETAILS }, sp?.part, `${openDetail.title}. ${openDetail.text}`, measure);
    const lower = at.edge === "bottom" ? at.y : at.y + Math.min(at.maxHeight, floatHeight(`${openDetail.title}. ${openDetail.text}`, at.width, measure));
    return { at, overNote: lower > h - NOTE, overNames: lower > box };
  });
  const fit = $derived(fitFrame(s.frame, w, h, s.yUp, NOTE + DETAILS));

  // Numbers a step changed glide there; numbers that follow a lesson value are drawn as they come.
  const glide = new Glide(520);
  const previous = new Map<string, number>();
  const targets = $derived(stepTargets(s.shapes, (p) => ctx.isLive(p)));
  let lastTargets: Record<string, number> = {};
  let lastShown: Record<string, number> = {};
  let drawn = false;
  $effect(() => {
    const t = targets;
    if (!changed(t, lastTargets)) return;
    // A number that was following a value and is now set by the step starts from where it was drawn.
    const seed = Object.fromEntries(Object.keys(t).filter((k) => !(k in lastTargets) && k in lastShown).map((k) => [k, lastShown[k]!]));
    if (Object.keys(seed).length) glide.to(seed, false);
    glide.to(t, drawn);
    lastTargets = t;
    // A new step: labels look for their best spots afresh (and glide there), rather than keeping one an old step pushed them to.
    previous.clear();
  });
  const value = (path: string, raw: number) => (ctx.isLive(path) ? raw : (glide.current[path] ?? raw));
  const shown = $derived(showShapes(s.shapes, value));
  $effect(() => {
    lastShown = stepTargets(shown, () => false);
  });

  // Paths a step reshapes morph; resizes and the first draw don't animate.
  const morphs = new Morphs(520);
  const paths = $derived(pathTargets(s.shapes, (p) => ctx.isLive(p)));
  $effect(() => morphs.update(paths, untrack(() => drawn)));

  const focus = $derived(litParts(s.focus, details, open, pointed));
  const scene = $derived(w > 0 && h > 0 ? buildScene({ shapes: shown, m: fit.m, focus, iconSize: Math.min(s.frame[0], s.frame[1]) / 6, points: (key, p) => morphs.view(key, { points: p.points.map(([x, y]) => ({ x, y })), smooth: Boolean(p.smooth), closed: Boolean(p.closed) }), measure }) : undefined);

  // Labels: placed clear of everything, gliding when one changes spot.
  const settle = new Settle();
  const bounds = $derived({ l: 2, t: 2, r: w - 2, b: h - 2 - NOTE - DETAILS });
  // A finger needs more room than a pointer: 44px targets on a phone-sized box, as the theme's --exa-hit.
  const spots = $derived(scene && details.length ? hotspots(details, scene, compact ? 44 : 24) : []);
  const moving = $derived(movingKeys(s.shapes, (p) => ctx.isLive(p)));
  const fading = $derived(fadingKeys(s.shapes, (p) => ctx.isLive(p)));
  const labels = $derived(scene && display.labels ? placeAll(scene, bounds, measure, previous, moving, fading) : new Map());
  let size = { w: 0, h: 0 };
  // Before the DOM updates: a label that changed spot starts its glide from where it was, not after a frame drawn at the new spot.
  $effect.pre(() => {
    const resized = size.w !== w || size.h !== h;
    size = { w, h };
    settle.update(labels.values(), !resized && untrack(() => drawn));
    for (const [key, p] of labels) previous.set(key, p.spot);
  });

  // Grid bands step from row to row, gliding briefly rather than smearing.
  const bandGlide = new Glide(200);
  const bandTargets = $derived(Object.fromEntries(s.shapes.flatMap((g, i) => (g.kind === "grid" ? (["row", "col"] as const).flatMap((k) => (g[k] === undefined || !Number.isFinite(g[k]) ? [] : [[`${g.id ?? i}.${k}`, Math.round(g[k]!)]])) : []))));
  let lastBands: Record<string, number> = {};
  $effect(() => {
    if (!changed(bandTargets, lastBands)) return;
    bandGlide.to(bandTargets, untrack(() => drawn));
    lastBands = bandTargets;
  });

  $effect(() => {
    if (scene) drawn = true;
  });
  $effect(() => () => (glide.destroy(), morphs.destroy(), settle.destroy(), bandGlide.destroy()));

  $effect(() => ctx.publish(published(s)));

  // First appearance builds in layers; later arrivals wait for the moving parts, then come in one by one.
  const born = performance.now();
  const known = new Set<string>();
  let arrivals = 0;
  function delayOf(it: Item | HandleItem, index: number): number {
    const entering = performance.now() - born < 300;
    if (entering) return ctx.enterDelay + firstDelay(it, index);
    if (known.has(it.key)) return 0;
    return laterDelay(arrivals++);
  }
  $effect(() => {
    if (!scene) return;
    for (const it of [...scene.items, ...scene.handles, ...scene.handles.flatMap((x) => x.children)]) known.add(it.key);
    arrivals = 0;
  });

  // Dragging: pointer px to the drawing's units, then only the axes the lesson left free.
  const toUnits = (p: Point) => {
    const u = apply(invert(fit.m), p.x, p.y);
    return { x: u.x, y: u.y };
  };
  const drag = (key: string) => handleDrag(s, key, ctx, toUnits);
</script>

<div class="sketch" bind:clientWidth={w} bind:clientHeight={h}>
  {#if scene}
    <svg viewBox="0 0 {w} {h}" role="img" aria-label={s.shapes.flatMap((x) => (x.kind === "section" ? [...x.reaches, ...x.gates].map((p) => p.label) : [x.label])).filter(Boolean).join(", ") || "A drawing"}>
      {#each scene.items as it, i (`${it.key}#${it.type === "shape" ? it.kind : it.type}${it.type === "text" ? `|${it.template}` : ""}`)}
        {#if it.type === "grid"}
          <g data-part={partsOfKey(it.key)}><Grid {it} delay={delayOf(it, i)} bands={bandsFor(it, s.shapes, bandGlide.current)} /></g>
        {:else if it.type !== "group"}
          <Shape {it} delay={delayOf(it, i)} />
        {/if}
      {/each}
      {#each spots as sp (sp.index)}
        {@const b = sp.box}
        <!-- Tap targets for the parts; the buttons under the drawing are the keyboard and screen-reader way in. -->
        <rect
          class="spot"
          class:on={open === sp.index}
          class:pointed={pointed === sp.index}
          x={b.l}
          y={b.t}
          width={b.r - b.l}
          height={b.b - b.t}
          rx="8"
          aria-hidden="true"
          onclick={() => toggle(sp.index)}
          onpointerenter={(e) => e.pointerType === "mouse" && (pointed = sp.index)}
          onpointerleave={() => (pointed = -1)}
        />
      {/each}
      {#each scene.handles as it, i (it.key)}
        {@const d = drag(it.key)}
        <Handle {it} delay={delayOf(it, i)} childDelay={(j) => delayOf(it.children[j]!, i + j)} active={d.active} onmove={d.move} onend={d.end} onkey={d.key} />
      {/each}
      {#each [...labels.values()] as l (`${l.id}|${l.text}`)}
        {@const p = settle.at(l.id, l.x, l.y)}
        <g data-part={partsOfKey(l.id)}><text
          class="label"
          class:hidden={l.hidden}
          class:focus={l.item.style.focus}
          class:muted={l.item.style.tone === "muted"}
          class:on-solid={l.inside && "type" in l.item && l.item.type === "shape" && l.item.style.fill === "solid"}
          x={p.x}
          y={p.y}
          dy="0.35em"
          style:opacity={l.hidden ? 0 : l.item.style.opacity}
          use:fadeIn={{ delay: delayOf(l.item, 0) + 200 }}>{l.text}</text
        ></g>
      {/each}
    </svg>
    {#if details.length}
      <div class="details-at" class:covered={floating?.overNames} style:bottom="{NOTE}px">
        <Details {details} {open} {compact} ontoggle={toggle} onpoint={(i) => (pointed = i)} bind:height={detailsH} />
      </div>
      {#if floating && openDetail}
        {@const d = openDetail}
        <!-- Clear of the open part when there's room, so the learner reads about it while seeing it. -->
        {@const at = floating.at}
        {#key open}
          <div
            class="float"
            class:scrolls={at.scrolls && !scrolledEnd}
            style:left="{at.left}px"
            style:width="{at.width}px"
            style:top={at.edge === "top" ? `${at.y}px` : undefined}
            style:bottom={at.edge === "bottom" ? `${h - at.y}px` : undefined}
            style:--float-max="{at.maxHeight}px"
            aria-hidden="true"
            use:fadeIn={{ duration: 180 }}
          >
            <p onscroll={(e) => (scrolledEnd = e.currentTarget.scrollTop + e.currentTarget.clientHeight >= e.currentTarget.scrollHeight - 2)}><strong>{d.title}.</strong> {d.text}</p>
            <button type="button" class="close exa-hit" tabindex="-1" aria-label="Close" onclick={() => toggle(open)}>×</button>
          </div>
        {/key}
      {/if}
    {/if}
    {#if s.note}<p class="note" class:covered={floating?.overNote} style:height="{NOTE}px">{s.note}</p>{/if}
  {/if}
</div>

<style>
  .sketch { position: relative; flex: 1; min-height: 0; width: 100%; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
  .label {
    font-family: var(--exa-f-ui); font-size: 13px; font-weight: 600; fill: var(--exa-text); text-anchor: middle; pointer-events: none;
    paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round;
    transition: fill 0.35s var(--exa-ease), opacity 0.25s var(--exa-ease);
  }
  .label.muted { fill: var(--exa-muted); }
  .label.focus { fill: var(--exa-accent); }
  .label.on-solid { fill: var(--exa-surface); stroke: none; }
  .details-at { position: absolute; left: 0; right: 0; transition: opacity 0.18s var(--exa-ease); }
  .details-at.covered { opacity: 0; pointer-events: none; }
  .float {
    position: absolute; z-index: 1; box-sizing: border-box; display: flex; gap: 8px; align-items: flex-start;
    padding: 10px 8px 10px 12px; border-radius: 12px; background: var(--exa-raised); border: 1px solid var(--exa-rule);
    box-shadow: 0 4px 16px color-mix(in srgb, var(--exa-ink) 18%, transparent);
  }
  /* Words that need more room than the spot has scroll inside it; the close button stays put. */
  .float p { box-sizing: border-box; max-height: calc(var(--float-max) - 20px); overflow-y: auto; overscroll-behavior: contain; margin: 0; flex: 1; font-size: 13px; line-height: 18px; color: var(--exa-text); text-wrap: pretty; }
  .float strong { color: var(--exa-accent); font-weight: 600; }
  .float.scrolls p { mask-image: linear-gradient(to bottom, var(--exa-text) calc(100% - 12px), transparent); }
  .close { flex: none; width: 22px; height: 22px; border: 0; border-radius: 11px; background: none; color: var(--exa-muted); font: 500 16px/1 var(--exa-f-ui); cursor: pointer; }
  .close:hover { color: var(--exa-text); background: var(--exa-hover); }
  /* Invisible but tappable until pointed at or open: its box follows live numbers, so it only shows when it's the subject. */
  .spot { fill: transparent; stroke: color-mix(in srgb, var(--exa-accent) 45%, transparent); stroke-width: 1.5px; stroke-dasharray: 4 4; cursor: pointer; opacity: 0; transition: opacity 0.2s var(--exa-ease); }
  .spot.pointed, .spot.on { opacity: 1; }
  .note {
    position: absolute; left: 0; right: 0; bottom: 0; margin: 0; display: flex; align-items: center; justify-content: center;
    font-size: 12px; line-height: 15px; color: var(--exa-muted); text-align: center; text-wrap: balance; overflow: hidden; padding: 0 16px;
    transition: opacity 0.18s var(--exa-ease);
  }
  .note.covered { opacity: 0; }
</style>
