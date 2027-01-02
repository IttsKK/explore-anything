<script lang="ts">
  import type { ComponentProps } from "@explore/kit-core";
  import { onMount, untrack } from "svelte";
  import { applyMoves, parseMoves, type Cube } from "../model/cube.ts";
  import { HOME, spotsNamed } from "../model/drill.ts";
  import "../guide/guide.css";
  import { keyed } from "../guide/keys.ts";
  import { mountStage } from "../guide/mount.ts";
  import Turns from "../guide/Turns.svelte";
  import type { Stage } from "../stage/stage.ts";
  import type { LookState } from "./spec.ts";

  let { state: s, ctx }: ComponentProps<LookState, object> = $props();
  let root: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let [w, h, cw, ch, made] = $state([0, 0, 0, 0, 0]);
  let stage = $state.raw<Stage | undefined>();
  let dead = $state(false);
  let run = 0;
  const wide = $derived((w >= 600 && w > h * 1.12) || (w >= 420 && w > h * 1.35));
  const at = $derived(Math.min(s.at, s.beats.length - 1));
  const beat = $derived(s.beats[at]!);
  const turns = $derived(parseMoves(beat.moves));
  const before = $derived(applyMoves(HOME, [s.start, ...s.beats.slice(0, at).map((b) => b.moves)].flatMap(parseMoves)));
  const ROUND = { front: 0, right: -1, back: 2, left: 1, under: 0 } as const;

  async function show(on: Stage) {
    const mine = ++run;
    const lit = beat.light.flatMap((p) => spotsNamed(before, p));
    const masked: Cube = beat.hide && lit.length ? [...before].map((c, i) => (i % 9 === 4 || lit.includes(i) ? c : "?")).join("") : before;
    made = 0;
    on.hurry();
    on.set(masked, on.shown !== masked);
    on.face(beat.view === "under" ? "under" : "home", ROUND[beat.view]);
    const point = (cube: Cube) => { const spots = beat.light.flatMap((p) => spotsNamed(cube, p)); on.find(beat.hide ? [] : spots); on.ask(turns.length ? [] : spots); };
    point(before);
    if (!turns.length) return;
    await new Promise((r) => setTimeout(r, 800));
    let cube = before;
    for (const m of turns) {
      if (mine !== run) return;
      on.point(m);
      await new Promise((r) => setTimeout(r, 300));
      if (mine !== run) return;
      on.find([]);
      await on.turn(m, 650);
      cube = applyMoves(cube, [m]);
      if (mine !== run) return;
      point(cube);
      made++;
    }
  }
  $effect(() => { void [beat, before]; const on = stage; if (on) untrack(() => void show(on)); });
  $effect(() => { if (cw && ch) stage?.size(cw, ch); });
  $effect(() => { const out = { at: at + 1, done: at === s.beats.length - 1 ? 1 : 0 }; untrack(() => ctx.publish(out)); });
  const go = (to: number) => { if (to >= 0 && to < s.beats.length) ctx.change({ at: to }, `Went to "${s.beats[to]!.title}"`); };
  onMount(() => mountStage(canvas, { onturn: () => {}, ontap: () => {} }, (x) => { x.turnable = false; x.front = true; x.size(cw, ch); stage = x; }, () => (dead = true)));
  function keydown(e: KeyboardEvent) { const to = keyed(e, root); if (!to) return; e.preventDefault(); if (e.key === " ") e.stopPropagation(); go(at + (to === "on" ? 1 : -1)); }
</script>

<svelte:window onkeydowncapture={keydown} />
<div class="cube-guide go" class:wide class:short={h < 400} bind:this={root} bind:clientWidth={w} bind:clientHeight={h}>
  <div class="picture"><div class="model" bind:clientWidth={cw} bind:clientHeight={ch}><canvas bind:this={canvas} aria-label="A 3D Rubik's Cube"></canvas></div>{#if dead}<p class="dead">This window can't draw in 3D.</p>{/if}</div>
  <div class="side">
    <div class="words">{#key at}<h3>{beat.title}</h3>{/key}{#if beat.say}<p>{beat.say}</p>{/if}</div>
    {#if turns.length}<Turns moves={turns} {made} over={made === turns.length} />{/if}
    <div class="ways row">
      {#if s.beats.length > 1}<button class="plain back" disabled={!at} onclick={() => go(at - 1)}>Back</button>{/if}
      {#if turns.length}<button class="plain" onclick={() => stage && void show(stage)}>Again</button>{/if}
      {#if at < s.beats.length - 1}<button class="main" onclick={() => go(at + 1)}>Next<kbd>space</kbd></button>{/if}
    </div>
  </div>
</div>
