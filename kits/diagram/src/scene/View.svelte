<script lang="ts">
  import { drawIn, fadeIn, fadeOut, land, minHit, shrink, type ComponentProps } from "@explore/kit-core";
  import { Glide } from "@explore/kit-core/ui";
  import Glyph from "./Glyph.svelte";
  import { REACH } from "./glyphs.ts";
  import { layoutScene, type Point } from "./layout.ts";
  import { describe, endTargets, sceneModel, targets, type DrawItem, type DrawLink } from "./model.ts";
  import { placeLinks } from "./paths.ts";
  import type { SceneDisplay, SceneState } from "./spec.ts";
  import { fillIn, itemName } from "./words.ts";

  let { state: s, display, ctx }: ComponentProps<SceneState, SceneDisplay> = $props();

  let w = $state(0);
  let h = $state(0);

  const model = $derived(sceneModel(s, display));
  const notes = $derived(display.labels ? s.notes : []);
  const top = $derived(notes.filter((n) => n.group === undefined && n.place === "above"));
  const bottom = $derived(notes.filter((n) => n.group === undefined && n.place === "below"));
  const layout = $derived(w > 0 && h > 0 ? layoutScene(model.groups, w, h, top.length, bottom.length, model.linked) : undefined);

  // Everything glides to where the layout puts it; a resize follows the panel at once.
  const glide = new Glide();
  let drawnAt = { w: 0, h: 0 };
  $effect(() => {
    if (!layout) return;
    const resized = drawnAt.w !== w || drawnAt.h !== h;
    drawnAt = { w, h };
    glide.to({ ...targets(layout), ...endTargets(model, layout) }, !resized);
  });
  $effect(() => () => glide.destroy());

  $effect(() => ctx.publish(model.values));

  const pos = $derived(glide.current);
  const at = (key: string): Point => ({ x: pos[`${key}.x`] ?? 0, y: pos[`${key}.y`] ?? 0 });
  // Names step aside while their items travel (a ring making room), so they never cross, and come back where they land.
  const goal = $derived(layout ? targets(layout) : {});
  const travelling = (key: string) => Math.hypot((goal[`${key}.x`] ?? 0) - (pos[`${key}.x`] ?? 0), (goal[`${key}.y`] ?? 0) - (pos[`${key}.y`] ?? 0)) > 3;
  const size = $derived(pos.size ?? 0);
  // A round's games keep their ends gliding on their own, so they turn round the circle as the round changes.
  const ends = (l: DrawLink): [Point, Point] => {
    if (!l.glides) return [at(l.a), at(l.b)];
    const end = (side: "a" | "b", item: string) => (pos[`end:${l.key}:${side}.x`] === undefined ? at(item) : at(`end:${l.key}:${side}`));
    return [end("a", l.a), end("b", l.b)];
  };
  const links = $derived(placeLinks(model, at, size, (g) => pos[`room:${g}`] ?? 0, ends));

  // Tapping an item isolates its links (and taps again, or on the background, bring them all back).
  // Only where the focus will stick: not while a formula drives it or a prediction holds it.
  const taps = $derived(new Map([...model.taps].map(([key, sets]) => [key, sets.filter((id) => ctx.writable(`links.${id}.focus`))] as const).filter(([, sets]) => sets.length > 0)));
  const anyFocus = $derived(model.focused.size > 0);
  function setFocus(sets: string[], value: number, summary: string) {
    ctx.change({ links: s.links.map((l) => (sets.includes(l.id) ? { ...l, focus: value } : l)) }, summary);
  }
  function tap(it: DrawItem) {
    const sets = taps.get(it.key);
    if (!sets) return;
    const who = it.name ?? `item ${it.index + 1}`;
    if (model.focused.has(it.key)) setFocus(sets, 0, "Showed every link again");
    else setFocus(sets, it.index + 1, `Tapped ${who}: ${model.links.filter((l) => l.a === it.key || l.b === it.key).length} links`);
  }
  function clearFocus() {
    const sets = [...new Set([...taps.values()].flat())];
    if (anyFocus && sets.length) setFocus(sets, 0, "Showed every link again");
  }
  /** A press on the empty background clears the focus. */
  function background(node: SVGSVGElement) {
    const down = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".tap")) clearFocus();
    };
    node.addEventListener("click", down as EventListener);
    return { destroy: () => node.removeEventListener("click", down as EventListener) };
  }
  const key = (e: KeyboardEvent, it: DrawItem) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      tap(it);
    } else if (e.key === "Escape") clearFocus();
  };

  // On first draw items land one after another, then links draw in. Later arrivals wait a beat, so the
  // items already there have begun to make room.
  const born = performance.now();
  const entering = () => performance.now() - born < 300;
  const itemDelay = (i: number) => (entering() ? ctx.enterDelay + 200 + Math.min(i, 24) * 35 : 140);
  const linkDelay = (i: number) => (entering() ? ctx.enterDelay + 450 + Math.min(model.items.length, 24) * 35 + Math.min(i, 30) * 45 : 0);
  const wordDelay = () => (entering() ? ctx.enterDelay + 700 : 0);

</script>

<div class="scene" bind:clientWidth={w} bind:clientHeight={h}>
  {#if layout}
    <svg viewBox="0 0 {w} {h}" role={taps.size ? "group" : "img"} aria-label={describe(s, model)} use:background>
      <g class="links">
        {#each links as l, i (l.key)}
          <g class="link t-{l.link.tone}" data-part={l.link.set} class:newest={l.link.newest} class:lit={l.link.lit} class:faded={l.link.faded} class:dashed={l.link.style === "dashed"} out:fadeOut>
            <path class="stroke" d={l.d} use:drawIn={{ delay: linkDelay(i), duration: 420 }} />
            {#if l.head}<path class="head" d={l.head} use:fadeIn={{ delay: linkDelay(i) + 300, duration: 200 }} />{/if}
          </g>
        {/each}
      </g>
      {#if display.labels}
        {#each links.filter((l) => l.link.tag) as l (l.key)}
          <text class="tag" x={l.tagAt.x} y={l.tagAt.y} dy="0.35em" use:fadeIn={{ duration: 200 }} out:fadeOut>{l.link.tag}</text>
        {/each}
      {/if}

      {#each model.items as it, i (it.key)}
        {@const p = at(it.key)}
        {@const can = taps.has(it.key)}
        <g class="item t-{it.tone}" class:out={it.out} transform="translate({p.x.toFixed(2)} {p.y.toFixed(2)})">
          <g class="leave" data-part={it.group} out:shrink>
            <g use:land={{ delay: itemDelay(i) }}>
              <circle class="glow" class:on={model.hot.has(it.key) || model.focused.has(it.key)} r={REACH[it.shape] * size + 5} />
              <Glyph shape={it.shape} s={size} solid={it.solid} turn={layout.groups.find((g) => g.id === it.group)?.turns[it.index] ?? 0} />
              {#if it.place === "inside" && it.name && size >= 18}
                <text class="inside" class:solid={it.solid} dy="0.35em" style:font-size="{Math.min(13, size * 0.4)}px">{it.name}</text>
              {/if}
            </g>
          </g>
          {#if can}
            <g
              class="tap"
              class:chosen={model.focused.has(it.key)}
              role="button"
              tabindex="0"
              aria-pressed={model.focused.has(it.key)}
              aria-label={model.focused.has(it.key) ? `Show every link again` : `Show only ${it.name ?? `item ${it.index + 1}`}'s links`}
              onclick={() => tap(it)}
              onkeydown={(e) => key(e, it)}
            >
              <circle class="ring" r={REACH[it.shape] * size + 3.5} />
              <circle class="hit" use:minHit={REACH[it.shape] * size + 4} />
            </g>
          {/if}
        </g>
        {#if (it.place === "below" || it.place === "side" || it.place === "outside") && it.name && layout.groups.find((g) => g.id === it.group)?.namesFit !== false}
          {@const n = at(`name:${it.key}`)}
          <text class="name" data-part={it.group} class:hot={model.hot.has(it.key) || model.focused.has(it.key)} class:out={it.out} class:away={travelling(`name:${it.key}`)} x={n.x} y={n.y} dy="0.35em" use:fadeIn={{ delay: itemDelay(i) + 150 }} out:fadeOut>{it.name}</text>
        {/if}
      {/each}

      {#each s.groups as g (g.id)}
        {#each layout.groups.find((l) => l.id === g.id)?.rows ?? [] as _, r (r)}
          {@const p = at(`row:${g.id}:${r}`)}
          <text class="name row" data-part={g.id} class:away={travelling(`row:${g.id}:${r}`)} x={p.x} y={p.y} dy="0.35em" use:fadeIn={{ delay: wordDelay() + 100 }} out:fadeOut>{g.rowLabels === "none" ? "" : itemName(g.rowLabels, r)}</text>
        {/each}
        {#if display.labels && g.label}
          {@const p = at(`label:${g.id}`)}
          <text class="label" data-part={g.id} x={p.x} y={p.y} dy="0.35em" use:fadeIn={{ delay: wordDelay() }}>{fillIn(g.label, model.counts)}</text>
        {/if}
        {#each notes.filter((n) => n.group === g.id) as n, j (j)}
          {@const k = notes.filter((m) => m.group === g.id && m.place === n.place).indexOf(n)}
          {@const p = at(`${n.place}:${g.id}:${k}`)}
          <text class="note t-{n.tone}" data-part={g.id} x={p.x} y={p.y} dy="0.35em" use:fadeIn={{ delay: wordDelay() }}>{fillIn(n.text, model.counts)}</text>
        {/each}
      {/each}
      {#each [...top.map((n, i) => ({ n, key: `top:${i}` })), ...bottom.map((n, i) => ({ n, key: `bottom:${i}` }))] as { n, key } (key)}
        {@const p = at(key)}
        <text class="note t-{n.tone}" x={p.x} y={p.y} dy="0.35em" use:fadeIn={{ delay: wordDelay() }}>{fillIn(n.text, model.counts)}</text>
      {/each}
    </svg>
  {/if}
</div>

<style>
  .scene { position: relative; flex: 1; min-height: 0; width: 100%; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }

  /* Links settle into a calm line; the newest of a reveal is the accent, a touch heavier. */
  .link { --line: color-mix(in srgb, var(--tone) 55%, var(--exa-stock)); }
  .link .stroke { fill: none; stroke: var(--line); stroke-width: var(--exa-stroke-2); stroke-linecap: round; transition: stroke 0.4s var(--exa-ease), stroke-width 0.4s var(--exa-ease); }
  .link .head { fill: var(--line); transition: fill 0.4s var(--exa-ease); }
  .link.dashed .stroke { stroke-dasharray: 5 5; }
  .link.newest { --line: var(--exa-accent); }
  .link.newest .stroke { stroke-width: var(--exa-stroke); }
  /* One item isolated: its links carry the accent, the rest step back to a faint web for context. */
  .link { transition: opacity 0.35s var(--exa-ease); }
  .link.lit { --line: var(--exa-accent); }
  .link.lit .stroke { stroke-width: var(--exa-stroke); }
  .link.faded { opacity: 0.16; }
  .tag { font-size: 11.5px; font-weight: 650; fill: var(--exa-accent); font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; }

  /* Sitting this round out: the item and its name step back. */
  .item > .leave, .name { transition: opacity 0.35s var(--exa-ease); }
  .item.out > .leave { opacity: 0.32; }
  .name.out { opacity: 0.45; }

  /* A tappable item: pointer, and a ring on hover or keyboard focus; solid while it's the one isolated. */
  .tap { cursor: pointer; outline: none; }
  .tap .hit { fill: transparent; }
  .tap .ring { fill: none; stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); opacity: 0; transition: opacity 0.2s var(--exa-ease); }
  .tap:hover .ring { opacity: 0.5; }
  .tap:focus-visible .ring, .tap.chosen .ring { opacity: 1; }

  .leave { transform-box: fill-box; transform-origin: center; }
  .glow { fill: var(--exa-accent); opacity: 0; transition: opacity 0.35s var(--exa-ease); }
  .glow.on { opacity: 0.16; }

  text { font-family: var(--exa-f-ui); text-anchor: middle; pointer-events: none; }
  /* A halo in the panel's colour keeps words legible where a line passes behind them. */
  .name, .label, .note { paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; }
  .inside { font-weight: 650; fill: var(--tone); font-variant-numeric: tabular-nums; }
  .inside.solid { fill: var(--exa-surface); }
  .name { font-size: 12.5px; font-weight: 600; fill: var(--exa-muted); font-variant-numeric: tabular-nums; transition: fill 0.35s var(--exa-ease), opacity 0.2s var(--exa-ease); }
  .name.hot { fill: var(--exa-accent); }
  .name.away { opacity: 0; }
  .name.row { text-anchor: end; }
  .label { font-size: 13px; font-weight: 600; fill: var(--exa-text); font-variant-numeric: tabular-nums; }
  .note { font-size: 12.5px; font-weight: 500; fill: var(--tone); font-variant-numeric: tabular-nums; }
  .note.t-ink { fill: var(--exa-body); }
</style>
