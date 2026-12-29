<script lang="ts">
  import { BEAT, fadeIn, fadeOut, land, shrink, short, type ComponentProps } from "@explore/kit-core";
  import { labelPart } from "./beats.ts";
  import { Glide } from "@explore/kit-core/ui";
  import { untrack } from "svelte";
  import { forceScale, headPath, shaftPath, velocityScale } from "./arrows.ts";
  import Backdrop from "./Backdrop.svelte";
  import Body from "./Body.svelte";
  import { speedWords } from "./drag.ts";
  import { frameAt, toneOf } from "./frame.ts";
  import Graph from "./Graph.svelte";
  import Handles from "./Handles.svelte";
  import { handleObstacles } from "./handles.ts";
  import { Labels } from "./labels.svelte.ts";
import { areasFor, aspectOf, levelFor } from "./layout.ts";
  import type { Blend } from "./moment.ts";
  import { publishWorld } from "./publishing.svelte.ts";
  import type { Run } from "./run.ts";
  import { Runner } from "./runner.svelte.ts";
  import { nameOf, unitOf } from "./series.ts";
  import { fixedKey, ghostState, keyOf, resolveSetup } from "./setup.ts";
  import type { WorldDisplay, WorldState } from "./spec.ts";
  import { fitBounds, mapper, scaleBar, windowFor, windowOf, type Window } from "./view.ts";
  import { describe, rewind } from "./words.ts";

  let { state: s, display, ctx }: ComponentProps<WorldState, WorldDisplay> = $props();

  let w = $state(0);
  let h = $state(0);
  const PAD = 8;

  // The runs: the world's own, and the ghost's.
  const setup = $derived(resolveSetup(s));
  const key = $derived(keyOf(setup));
  const ghostSetup = $derived.by(() => {
    const g = ghostState(s);
    return g ? resolveSetup(g) : undefined;
  });
  const ghostKey = $derived(ghostSetup ? keyOf(ghostSetup) : "");
  const main = new Runner();
  const ghostRunner = new Runner(0.8);
  // A new run glides in only when a step or the AI moved something (a jump). A live value
  // glides on its own and a drag follows the hand, so those show their run at once.
  const fixed = $derived(fixedKey(s, (p) => ctx.isLive(p)));
  let lastFixed: string | undefined;
  let lastGhostFixed: string | undefined;
  $effect(() => {
    void key;
    const until = s.until;
    const f = fixed;
    untrack(() => {
      main.eager = Boolean(dragging);
      main.want(setup, s.time, until, f !== lastFixed && !dragging);
      lastFixed = f;
    });
  });
  $effect(() => {
    void ghostKey;
    const until = s.until;
    const f = `${fixed} ${JSON.stringify(s.ghost ?? null)}`;
    untrack(() => {
      ghostRunner.eager = Boolean(dragging);
      if (ghostSetup) ghostRunner.want(ghostSetup, s.time, until, f !== lastGhostFixed && !dragging);
      else ghostRunner.clear();
      lastGhostFixed = f;
    });
  });
  $effect(() => {
    const t = s.time;
    untrack(() => {
      main.seek(t);
      ghostRunner.seek(t);
    });
  });
  $effect(() => () => (main.destroy(), ghostRunner.destroy(), labels.destroy(), win.destroy()));

  const t = $derived(Math.max(0, s.time));
  // A run worked out further (version) redraws too: the dashed path ahead grows with it.
  const blend = $derived.by<Blend | undefined>(() => (void main.version, main.shown ? { shown: main.shown, from: main.from, mix: main.mix } : undefined));
  const ghost = $derived.by<Blend | undefined>(() => (void ghostRunner.version, ghostSetup && ghostRunner.shown ? { shown: ghostRunner.shown, from: ghostRunner.from, mix: ghostRunner.mix } : undefined));

  // Where things go: the scene, and the graph under it or beside it (layout.ts).
  const areas = $derived(areasFor(w, h, Boolean(s.graph), aspectOf(setup, s.view, s.until), PAD));
  // The graph first draws once its run is worked out, so its scale doesn't open on a run that's still gliding in.
  let graphReady = $state(false);
  $effect(() => {
    if (!s.graph) graphReady = false;
    else if (main.settled) graphReady = true;
  });
  const box = $derived(areas.inner);
  const sceneW = $derived(Math.max(1, box.r - box.l));
  const sceneH = $derived(Math.max(1, box.b - box.t));

  // The window onto the world: written, or fitted to the setup and its runs. It glides when the
  // runs change, follows a resize at once, and holds still while the learner drags.
  let dragging = $state<{ kind: "launch" | "place" | "angle"; id: string } | null>(null);
  const win = new Glide(520);
  let sizedFor = "";
  const target = $derived.by((): Window | undefined => {
    if (!w || !h || !main.shown) return undefined;
    if (s.view) return windowOf(s.view, sceneW, sceneH);
    if (!main.settled) return undefined;
    const runs = [main.shown, ...(ghostRunner.shown && ghostSetup ? [ghostRunner.shown] : [])];
    return windowFor(fitBounds(main.shown.setup, runs, s.until), sceneW, sceneH, main.shown.setup.ground?.y ?? null);
  });
  $effect(() => {
    const next = target;
    if (!next || untrack(() => dragging)) return;
    // A panel resize follows at once; a layout change inside the same panel (a graph coming or going) glides.
    const size = `${w}x${h}`;
    const had = untrack(() => win.current.x0 !== undefined);
    win.to({ ...next }, had && sizedFor === size);
    sizedFor = size;
  });
  // Always shaped to the box: when the box changes (a graph comes or goes) before the new window
  // is known, the old one is shown whole in the new box instead of stretched off it.
  const shownWin = $derived.by<Window | undefined>(() => {
    const c = win.current as unknown as Partial<Window>;
    return c.x0 === undefined ? undefined : windowOf({ x: [c.x0, c.x1!], y: [c.y0!, c.y1!] }, sceneW, sceneH);
  });
  const m = $derived(shownWin ? mapper(shownWin, box.l, box.t, sceneW, sceneH) : undefined);

  // One scale for all forces and one for all velocities, from the setup and the window.
  const reach = $derived(Math.min(sceneW, sceneH));
  const perN = $derived(forceScale(setup, Object.fromEntries(s.bodies.map((b) => [b.id, b.arrows])), reach * 0.13));
  const perV = $derived(shownWin ? velocityScale(setup, shownWin.y1 - shownWin.y0, reach * 0.2) : 1);

  // Kept runs: the learner's last few launches or drags in this step.
  let kept = $state.raw<{ run: Run; label: string; id: string }[]>([]);
  let ownUntil = 0;
  $effect(() => {
    void key;
    if (!untrack(() => dragging) && performance.now() > ownUntil) kept = [];
  });
  $effect(() => {
    if (display.keep < kept.length) kept = kept.slice(0, display.keep);
  });

  function grab(kind: "launch" | "place" | "angle", id: string) {
    if (dragging) return;
    dragging = { kind, id };
    const b = s.bodies.find((x) => x.id === id);
    if (display.keep > 0 && main.shown && kind === "launch" && b) {
      const label = speedWords(b.vx, b.vy);
      kept = [{ run: main.shown, label, id }, ...kept.filter((k) => k.label !== label)].slice(0, display.keep);
    }
    if (s.time > 0 && ctx.writable("time")) rewind(s.time, (v) => ctx.change({ time: v }));
  }
  function release() {
    dragging = null;
    ownUntil = performance.now() + 700;
  }
  const showAhead = $derived.by(() => {
    if (!dragging) return new Set<string>();
    if (dragging.kind !== "angle") return new Set([dragging.id]);
    return new Set(s.bodies.filter((b) => b.on === dragging!.id).map((b) => b.id));
  });

  const labels = new Labels();
  const frame = $derived(blend && m ? frameAt({ s, display, setup, main: blend, ghost, kept: kept.map((k) => ({ ...k, run: { shown: k.run, mix: 1 } })), t, m, box, perN, perV, showAhead, whole: main.whole ? { shown: main.whole, mix: 1 } : undefined }) : undefined);
  const bar = $derived(shownWin && display.scale ? scaleBar(shownWin) : 0);
  const hud = $derived([...(display.clock ? [{ l: box.l, t: box.t, r: box.l + 64, b: box.t + 20 }] : []), ...(bar && m ? [{ l: box.r - bar * m.k - 8, t: box.t, r: box.r, b: box.t + 24 }] : [])]);
  const held = $derived(m ? handleObstacles(s, setup, ctx, m, perV) : { segments: [], dots: [] });
  const spots = $derived(
    frame ? labels.place(frame.asks, { ...frame.obstacles, segments: [...(frame.obstacles.segments ?? []), ...held.segments], dots: [...(frame.obstacles.dots ?? []), ...held.dots], rects: [...(frame.obstacles.rects ?? []), ...hud] }) : [],
  );

  // Beside the scene, a graph of heights shares its vertical scale (Graph.svelte).
  const level = $derived(areas.side && m && s.graph ? levelFor(setup, s.graph.plot, m) : undefined);

  publishWorld({ key: () => key, ids: () => s.bodies.map((b) => b.id), blend: () => blend, t: () => t, until: () => s.until, main, ghost: ghostRunner, ghostOn: () => Boolean(ghostSetup) }, { publish: (v) => ctx.publish(v) });

  const born = performance.now();
  const delay = (layer: number) => (performance.now() - born < 300 ? ctx.enterDelay + layer : 0);
  const graphLines = $derived(
    (s.graph?.plot ?? []).map((p) => {
      const i = s.bodies.findIndex((b) => b.id === p.of.split(".")[0]);
      return { of: p.of, tone: p.tone ?? (i >= 0 ? toneOf(s, i) : "ink"), name: p.label ?? nameOf(p.of, (id) => s.bodies.find((b) => b.id === id)?.label ?? id) };
    }),
  );
</script>

<div class="world" bind:clientWidth={w} bind:clientHeight={h}>
  {#if frame && m}
    <svg viewBox="0 0 {w} {h}" role="img" aria-label={describe(s, setup)}>
      <Backdrop {setup} {m} box={areas.scene} tones={Object.fromEntries(s.surfaces.map((f) => [f.id, f.tone ?? "ink"]))} {delay} />

      <g class="dashes">
        {#each frame.dashes as d (d.key)}
          <path class="dash {d.kind} t-{d.tone}" data-part={d.key.startsWith("ahead:") ? d.key.slice(6) : undefined} d={d.d} style:stroke-dashoffset={d.offset ? `${d.offset}px` : undefined} use:fadeIn={{ delay: delay(BEAT.derived) }} out:fadeOut />
        {/each}
      </g>
      {#each frame.trails as tr (tr.id)}
        <g class="trail t-{tr.tone}" data-part={tr.id} use:fadeIn={{ delay: delay(BEAT.derived) }} out:fadeOut>
          {#each tr.chunks as c, i (i)}<path d={c.d} style:opacity={c.opacity} />{/each}
        </g>
      {/each}
      {#each frame.dots as g (g.id)}
        <g class="dots t-{g.tone}" data-part={g.id} out:fadeOut>
          {#each g.dots as d (d.key)}<circle cx={d.x} cy={d.y} r="2.6" style:opacity={d.opacity} />{/each}
        </g>
      {/each}

      {#each frame.bodies as b (`${b.ghost ? "ghost" : "body"}:${b.id}`)}
        <g class="body t-{b.tone}" transform="translate({b.x.toFixed(2)} {b.y.toFixed(2)})">
          <g out:shrink data-part={b.ghost ? undefined : b.id}>
            <g use:land={{ delay: b.ghost ? delay(BEAT.derived) : delay(BEAT.point) || 140 }}>
              <g transform="rotate({b.rot.toFixed(2)})"><Body shape={b.shape} w={b.w} h={b.h} ghost={b.ghost} /></g>
            </g>
          </g>
        </g>
      {/each}

      {#each frame.arrows as a (a.key)}
        <g class="arrow {a.kind}" data-part={a.key.replace(":", "-")} use:fadeIn={{ delay: delay(BEAT.derived) }} out:fadeOut>
          <path class="halo" d={shaftPath(a)} />
          <path class="shaft" d={shaftPath(a)} />
          <path class="head" d={headPath(a)} />
        </g>
      {/each}

      {#each frame.markers as mk (mk.id)}
        <path class="marker t-{mk.tone}" d="M6,0L-4,-5L-4,5Z" transform="translate({mk.x.toFixed(1)} {mk.y.toFixed(1)}) rotate({mk.rot.toFixed(1)})" out:fadeOut />
      {/each}

      {#each spots as l (l.id)}
        {#if !l.hidden}
          <text class="label" data-part={labelPart(l.id)} class:arrowlabel={l.id.startsWith("arrow:")} x={l.x.toFixed(1)} y={l.y.toFixed(1)} dy="0.35em" style:font-size="{l.size}px" style:font-weight={l.weight} use:fadeIn={{ delay: delay(BEAT.label) }} out:fadeOut>{l.text}</text>
        {/if}
      {/each}

      {#if display.clock}
        <text class="clock num" x={box.l + 2} y={box.t + 12} use:fadeIn={{ delay: delay(BEAT.label) }}>{t.toFixed(2)} s</text>
      {/if}
      {#if bar}
        <g class="scalebar" use:fadeIn={{ delay: delay(BEAT.label) }}>
          <path d="M{box.r - bar * m.k},{box.t + 18}v-4M{box.r - bar * m.k},{box.t + 16}H{box.r}M{box.r},{box.t + 18}v-4" />
          <text class="num" x={box.r - (bar * m.k) / 2} y={box.t + 8} text-anchor="middle">{short(bar, 2)} m</text>
        </g>
      {/if}

      {#if areas.graph && blend && graphReady}
        <Graph lines={graphLines} unit={s.graph?.unit ?? unitOf(s.graph!.plot[0]!.of)} main={blend} {ghost} version={main.version} until={s.until} {t} box={areas.graph} ahead={display.path === "ahead"} marks={s.graph?.marks ?? []} ghostWhole={s.ghost?.path === "ahead"} {delay} {level} />
      {/if}

      <Handles {s} {setup} {m} {perV} {ctx} {delay} {grab} {release} />
    </svg>
  {/if}
</div>

<style>
  .world { position: relative; flex: 1; min-height: 0; width: 100%; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: hidden; }
  .dash { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .dash.ahead { stroke: color-mix(in srgb, var(--tone) 60%, var(--exa-stock)); stroke-width: var(--exa-stroke-2); stroke-dasharray: 5 6; }
  .dash.ghost { stroke: var(--exa-muted); stroke-width: 1.5; stroke-dasharray: 4 5; opacity: 0.8; }
  .dash.kept { stroke: var(--exa-muted); stroke-width: 1.5; stroke-dasharray: 2 5; opacity: 0.75; }
  .trail path { fill: none; stroke: color-mix(in srgb, var(--tone) 55%, var(--exa-stock)); stroke-width: var(--exa-stroke-2); stroke-linecap: round; stroke-linejoin: round; }
  .dots circle { fill: color-mix(in srgb, var(--tone) 70%, var(--exa-stock)); }

  .arrow .shaft { fill: none; stroke: var(--exa-ink); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  .arrow .head { fill: var(--exa-ink); stroke: var(--exa-stock); stroke-width: 1; paint-order: stroke; }
  .arrow .halo { fill: none; stroke: var(--exa-stock); stroke-width: 5; stroke-linecap: round; }
  .arrow.velocity .shaft { stroke: var(--exa-accent); }
  .arrow.velocity .head { fill: var(--exa-accent); }
  .arrow.net .shaft { stroke-dasharray: none; stroke-width: var(--exa-stroke); }
  .marker { fill: var(--tone); }

  text { font-family: var(--exa-f-ui); text-anchor: middle; pointer-events: none; }
  .label { fill: var(--exa-text); paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; }
  .label.arrowlabel { fill: var(--exa-body); font-style: italic; font-family: var(--exa-f-math); }
  .clock { text-anchor: start; font-size: 12.5px; font-weight: 600; fill: var(--exa-body); font-variant-numeric: tabular-nums; }
  .scalebar path { fill: none; stroke: var(--exa-muted); stroke-width: 1.25; stroke-linecap: round; }
  .scalebar text { font-size: 11px; fill: var(--exa-muted); font-variant-numeric: tabular-nums; }
</style>
