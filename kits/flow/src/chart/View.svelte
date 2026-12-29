<script lang="ts">
  import { drawIn, fadeOut, type ComponentProps, type Point } from "@explore/kit-core";
  import { Glide } from "@explore/kit-core/ui";
  import { formatNumber } from "@explore/engine";
  import { untrack } from "svelte";
  import Edge from "./Edge.svelte";
  import { Follow } from "./follow.svelte.ts";
  import { toPath, type Pt } from "./geometry.ts";
  import { edgeId, on } from "./graph.ts";
  import { dragSummary, project, segment, toggleEdge, toggleNode } from "./interact.ts";
  import { forget, lostIn, Motion } from "./lost.ts";
  import { canvasMeasure } from "./measure.ts";
  import { chartModel, describeChart, leadAt } from "./model.ts";
  import Node from "./Node.svelte";
  import { layoutScene, type Direction } from "./scene.ts";
  import type { ChartDisplay, ChartState } from "./spec.ts";
  import { placeEdgeWords, type WordSpot } from "./edgewords.ts";
  import { edgeTexts, frameTokens } from "./frame.ts";
  import Grips from "./Grips.svelte";
  import Handle from "./Handle.svelte";
  import Tokens from "./Tokens.svelte";
  import type { Ghost } from "./tokens.ts";
  import Words from "./Words.svelte";

  let { state: s, display, ctx }: ComponentProps<ChartState, ChartDisplay> = $props();

  let w = $state(0);
  let h = $state(0);
  let fonts = $state(0);
  const measure = canvasMeasure();
  if (typeof document !== "undefined") document.fonts?.ready.then(() => fonts++);

  const model = $derived(chartModel(s));
  let published = "";
  $effect(() => {
    const json = JSON.stringify(model.values);
    if (json === published) return;
    published = json;
    ctx.publish(model.values);
  });

  // Lay out again only when the structure changes, never because a token moved.
  const tags = $derived(s.tokens.some((t) => t.shape === "tag"));
  const layoutKey = $derived(
    JSON.stringify([s.nodes.map((n) => [n.id, n.label, n.sub, n.shape, n.value !== undefined]), s.edges.map((e) => [e.from, e.to, e.id, e.style, e.label, on(e.lit, false)]), model.shown, s.layout, s.direction, display, w, h, fonts, tags]),
  );
  let was: Direction | undefined;
  const scene = $derived.by(() => {
    void layoutKey;
    return untrack(() => (w > 0 && h > 0 ? layoutScene({ nodes: s.nodes, edges: s.edges, display, layout: s.layout, direction: s.direction, shown: model.shown, w, h, measure, was, top: tags ? 30 : 0 }) : undefined));
  });

  // Everything on screen glides to where the layout puts it; a resize follows at once.
  const glide = new Glide();
  let drawnAt = "";
  $effect(() => {
    if (!scene) return;
    if (scene.dir !== "ring") was = scene.dir;
    const size = `${w}x${h}:${fonts}`;
    const resized = size !== drawnAt;
    drawnAt = size;
    const t: Record<string, number> = { s: scene.s };
    for (const [id, n] of Object.entries(scene.nodes)) Object.assign(t, { [`n:${id}:x`]: n.x, [`n:${id}:y`]: n.y, [`n:${id}:w`]: n.w, [`n:${id}:h`]: n.h });
    for (const [id, pts] of Object.entries(scene.edges)) pts.forEach((p, i) => Object.assign(t, { [`e:${id}:${i}:x`]: p.x, [`e:${id}:${i}:y`]: p.y }));
    glide.to(t, !resized);
  });
  $effect(() => () => glide.destroy());

  const geo = $derived.by(() => {
    const c = glide.current;
    const nodes = Object.fromEntries(s.nodes.filter((n) => c[`n:${n.id}:x`] !== undefined).map((n) => [n.id, { shape: n.shape, x: c[`n:${n.id}:x`]!, y: c[`n:${n.id}:y`]!, w: c[`n:${n.id}:w`]!, h: c[`n:${n.id}:h`]! }]));
    const edges: Record<string, Pt[]> = {};
    for (const e of s.edges) {
      const id = edgeId(e);
      if (c[`e:${id}:0:x`] === undefined) continue;
      edges[id] = Array.from({ length: scene ? (scene.edges[id]?.length ?? 0) : 0 }, (_, i) => ({ x: c[`e:${id}:${i}:x`]!, y: c[`e:${id}:${i}:y`]! }));
    }
    return { nodes, edges, s: c.s ?? 1 };
  });

  const shownIds = $derived(new Set(s.nodes.slice(0, model.shown).map((n) => n.id)));
  const newest = $derived(s.shown !== undefined && model.shown < s.nodes.length ? s.nodes[model.shown - 1]?.id : undefined);

  // Packets on a hop that leaves the route are lost where they are.
  let lost = $state.raw<Record<string, number>>({});
  let ghosts = $state<Ghost[]>([]);
  let routesWas: typeof model.routes = {};
  // After a jump a stream's packets fade out where they were and in where they are now.
  let epoch = $state<Record<string, number>>({});
  const motion = new Motion();
  $effect(() => {
    const back = motion.note(s.tokens, performance.now());
    if (back.length) lost = forget(untrack(() => lost), back);
  });
  $effect(() => {
    const routes = model.routes;
    untrack(() => {
      const now = performance.now();
      const found = lostIn(s.tokens, routesWas, routes, geo, lost, (id) => motion.moving(id, now));
      routesWas = routes;
      for (const id of found.jumped) epoch[id] = (epoch[id] ?? 0) + 1;
      if (found.ghosts.length) {
        ghosts = [...ghosts, ...found.ghosts];
        const keys = new Set(found.ghosts.map((g) => g.key));
        setTimeout(() => (ghosts = ghosts.filter((g) => !keys.has(g.key))), 800);
      }
      const next = forget(found.lost, found.jumped);
      if (next !== lost) lost = next;
    });
  });
  $effect(() => {
    if (!frame.stale.length) return;
    const next = { ...untrack(() => lost) };
    for (const k of frame.stale) delete next[k];
    lost = next;
  });

  const live = (path: string) => ctx.isLive(path) && ctx.writable(path);
  const handles = $derived(new Set(s.edges.flatMap((e, j) => (live(`edges.${segment(e, j)}.up`) ? [edgeId(e)] : []))));

  // Edge words take a clear spot, chosen on the layout it's heading to, and ride along as it glides.
  const texts = $derived(edgeTexts(s, shownIds, display.labels, scene?.compact ?? false, display.costs));
  let picks: ReadonlyMap<string, number> | undefined;
  const wordPlace = $derived.by(() => {
    if (!scene) return {};
    const nodes = s.nodes.filter((n) => shownIds.has(n.id) && scene.nodes[n.id]).map((n) => scene.nodes[n.id]!);
    const nodeHandles = s.nodes.flatMap((n, i) => {
      const p = scene.nodes[n.id];
      return p && shownIds.has(n.id) && live(`nodes.${segment(n, i)}.up`) ? [{ x: p.x + p.w / 2 - 4, y: p.y - p.h / 2 + 4 }] : [];
    });
    const paths = Object.fromEntries(s.edges.filter((e) => shownIds.has(e.from) && shownIds.has(e.to) && scene.edges[edgeId(e)]).map((e) => [edgeId(e), scene.edges[edgeId(e)]!]));
    const r = placeEdgeWords({ edges: s.edges, paths, words: texts, nodes, handles, nodeHandles, measure, w, h }, untrack(() => picks));
    picks = r.picks;
    return r.spots;
  });
  const wordFollow = new Follow();
  $effect(() => wordFollow.set(Object.fromEntries(Object.entries(wordPlace).map(([id, o]) => [id, { x: o.f, y: o.by }]))));
  $effect(() => () => wordFollow.destroy());
  const wordSpots = $derived<Record<string, WordSpot>>(Object.fromEntries(Object.entries(wordFollow.current).map(([id, p]) => [id, { f: p.x, by: p.y }])));

  const frame = $derived(
    frameTokens({
      s, model, geo, lost, shownIds, measure, w, h,
      words: display.labels,
      compact: scene?.compact ?? false,
      costs: display.costs,
      canDrag: (id) => live(`tokens.${id}.at`),
      wordSpots,
    }),
  );

  // Words beside tokens settle into a clear spot rather than jumping between spots.
  const follow = new Follow();
  $effect(() => follow.set(frame.offsets(untrack(() => follow.current))));
  $effect(() => () => follow.destroy());
  const chips = $derived(frame.chips.map((c) => ({ ...c, x: c.x + (follow.current[c.key]?.x ?? 0), y: c.y + (follow.current[c.key]?.y ?? 0) })));

  function change(patch: Record<string, unknown>, summary?: string) {
    ctx.change(patch, summary);
  }
  const apply = (r: { patch: Record<string, unknown>; summary: string }) => {
    motion.toggle(performance.now());
    change(r.patch, r.summary);
  };
  function grab(token: string, p: Point) {
    const t = s.tokens.find((x) => x.id === token);
    const r = model.routes[token];
    if (!t || !r) return;
    const at = project(r, geo, p, leadAt(t.at, r, t.repeat));
    change({ tokens: s.tokens.map((x) => (x.id === token ? { ...x, at } : x)) });
  }
  function release(token: string) {
    const t = s.tokens.find((x) => x.id === token);
    const r = model.routes[token];
    if (t && r) change({ tokens: s.tokens }, dragSummary(s, t, r));
  }
  function step(token: string, by: number) {
    const t = s.tokens.find((x) => x.id === token);
    const r = model.routes[token];
    if (!t || !r) return;
    const now = leadAt(t.at, r, t.repeat);
    const at = Math.max(0, Math.min(r.reach, by > 0 ? Math.floor(now + 1e-6) + 1 : Math.ceil(now - 1e-6) - 1));
    const next = { ...t, at };
    change({ tokens: s.tokens.map((x) => (x.id === token ? next : x)) }, dragSummary(s, next, r));
  }

  // On first draw boxes land in order, then edges draw in, then words, then tokens. Later
  // arrivals wait for the boxes already there to make room.
  const born = performance.now();
  const entering = () => performance.now() - born < 300;
  const per = $derived(Math.min(80, 700 / s.nodes.length));
  const nodeDelay = (i: number) => (entering() ? ctx.enterDelay + 120 + i * per : 260);
  const edgeDelay = (j: number) => (entering() ? ctx.enterDelay + 260 + model.shown * per + Math.min(j, 16) * 45 : 520);
  const wordDelay = () => (entering() ? ctx.enterDelay + 560 + model.shown * per + Math.min(s.edges.length, 16) * 45 : 0);
  const fmt = (v: number | undefined, f: string | undefined) => (v === undefined ? undefined : formatNumber(v, f));
</script>

<div class="chart" bind:clientWidth={w} bind:clientHeight={h}>
  {#if scene}
    <svg viewBox="0 0 {w} {h}" role="img" aria-label={describeChart(s, model)}>
      <g class="edges">
        {#each s.edges as e, j (edgeId(e))}
          {@const id = edgeId(e)}
          {#if shownIds.has(e.from) && shownIds.has(e.to) && geo.edges[id]}
            <Edge edge={e} {id} points={geo.edges[id]!} lit={on(e.lit, false)} up={on(e.up, true)} clickable={live(`edges.${segment(e, j)}.up`)} toggle={() => apply(toggleEdge(s, j))} delay={edgeDelay(j)} />
          {/if}
        {/each}
      </g>
      <g class="trails">
        {#each frame.trails as t (t.key)}
          <!-- A token's lit trail belongs to it: a beat that brings the token in brings this too. -->
          <g data-part={t.key.split(":")[0]}>
          {#if t.whole}
            <path class="trail" d={toPath(t.points)} style:opacity={t.strength} use:drawIn={{ delay: entering() ? wordDelay() : 150, duration: 450 }} out:fadeOut />
          {:else}
            <path class="trail" d={toPath(t.points)} style:opacity={t.strength} out:fadeOut />
          {/if}
          </g>
        {/each}
      </g>
      <Tokens markers={frame.markers.map((m) => (epoch[m.token] ? { ...m, key: `${m.key}@${epoch[m.token]}` } : m))} {ghosts} s={geo.s} delay={wordDelay() + 150} />
      <g class="handles">
        {#each s.edges as e, j (edgeId(e))}
          {@const id = edgeId(e)}
          {#if handles.has(id) && shownIds.has(e.from) && shownIds.has(e.to) && geo.edges[id]}
            <Handle name={id} points={geo.edges[id]!} up={on(e.up, true)} toggle={() => apply(toggleEdge(s, j))} delay={edgeDelay(j)} />
          {/if}
        {/each}
      </g>
      {#each s.nodes as n, i (n.id)}
        {#if shownIds.has(n.id) && geo.nodes[n.id] && scene.boxes[n.id]}
          <Node
            node={n}
            at={geo.nodes[n.id]!}
            box={scene.boxes[n.id]!}
            s={geo.s}
            glow={frame.glow[n.id]?.glow ?? 0}
            glowTone={frame.glow[n.id]?.tone}
            lit={on(n.lit, false) || newest === n.id}
            up={on(n.up, true)}
            value={fmt(n.value, n.format)}
            clickable={live(`nodes.${segment(n, i)}.up`)}
            toggle={() => apply(toggleNode(s, i))}
            delay={nodeDelay(i)}
            wordDelay={entering() ? wordDelay() - 200 : nodeDelay(i) + 120}
          />
        {/if}
      {/each}
      <Grips markers={frame.markers} s={geo.s} delay={wordDelay() + 150} {grab} {release} {step} />
      <Words {chips} flags={frame.flags} words={frame.edgeWords} delay={wordDelay()} />
    </svg>
  {/if}
</div>

<style>
  .chart { position: relative; flex: 1; min-height: 0; width: 100%; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
  .trail { fill: none; stroke: var(--exa-accent); stroke-width: var(--exa-stroke); stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
</style>
