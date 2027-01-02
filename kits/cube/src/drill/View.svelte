<script lang="ts">
  import type { ComponentProps } from "@explore/kit-core";
  import { onMount, untrack } from "svelte";
  import { applyMove, applyMoves, inverse, type Cube } from "../model/cube.ts";
  import { caseFor, dice, F2L, finished, HOME, matters, pairName, SHAPES, spotting, type Ask, type Got } from "../model/drill.ts";
  import { lookAt } from "../model/explain.ts";
  import { pieceOf } from "../model/task.ts";
  import { notThat, sayOn } from "../model/words.ts";
  import "../guide/guide.css";
  import { keyed } from "../guide/keys.ts";
  import { mountStage } from "../guide/mount.ts";
  import Turns from "../guide/Turns.svelte";
  import type { Stage } from "../stage/stage.ts";
  import Rounds from "./Rounds.svelte";
  import Score from "./Score.svelte";
  import type { DrillState } from "./spec.ts";

  let { state: s, ctx }: ComponentProps<DrillState, object> = $props();
  let root: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let [w, h, cw, ch] = $state([0, 0, 0, 0]);
  let stage = $state.raw<Stage | undefined>();
  let dead = $state(false);
  const wide = $derived((w >= 600 && w > h * 1.12) || (w >= 420 && w > h * 1.35));

  const ask = $derived<Ask>({ topic: s.topic, cases: s.cases, moves: s.moves, name: s.name, why: s.why, seed: s.seed, redo: s.redo });
  /** The set of goes this is, so a step that asks for another starts clean. */
  const set = $derived(JSON.stringify([ask, s.ask, s.rounds, s.on, s.help]));
  const round = $derived(s.results.length);
  const over = $derived(round >= s.rounds);
  const mine = $derived(s.on === "mine" && s.ask === "do");
  /** The one on screen, kept there after it's done until they go on. */
  let go = $state.raw<{ round: number; set: string; case: ReturnType<typeof caseFor>; spot?: ReturnType<typeof spotting> } | undefined>();
  let cube = $state<Cube>(HOME);
  /** setup: getting their own cube to the case. try: theirs to do. turns: following them. won: finished, and what happened. */
  let phase = $state<"setup" | "try" | "turns" | "won">("try");
  let [made, hint, note, good] = $state([0, false, "", false]);
  let helped = $state<"" | "together" | "hint" | "shown" | "missed">("");
  let moving = $state(false);
  let picked = $state("");
  let began = 0;

  const c = $derived(go?.case);
  const title = $derived(s.ask === "spot" ? "Find the partner" : s.moves ? (s.name ?? "Practice") : ({ f2l: "F2L pairs", cross: "White cross", yellowCross: "Yellow cross" }[s.topic] ?? c?.name ?? ""));
  const choices = $derived.by(() => {
    const all = s.topic === "yellowCross" ? SHAPES : F2L;
    const ids = s.cases.length ? s.cases.slice(0, 4) : s.topic === "yellowCross" ? Object.keys(SHAPES) : ["ready", "clash", "apart", "whiteUp"];
    return ids.map((id) => ({ id, ...all[id]! }));
  });

  function begin() {
    const naming = s.ask === "name" && !s.cases.length ? { ...ask, cases: choices.map((x) => x.id) } : ask;
    // Names come up in no order, or the next one could be guessed.
    const n = s.ask === "name" ? { ...naming, cases: [naming.cases.length ? naming.cases[dice(s.seed * 31 + round * 7)(Math.min(4, naming.cases.length))]! : ""] } : naming;
    const it = caseFor(n, round, s.ask === "do" ? s.results : []);
    go = { round, set, case: it, ...(s.ask === "spot" && { spot: spotting(s.seed * 997 + round) }) };
    [made, note, good, helped, picked] = [0, "", false, "", ""];
    hint = s.help === "fade" && round === 1 && !s.redo.length;
    if (hint) helped = "hint";
    cube = go.spot?.cube ?? applyMoves(HOME, it.setup);
    phase = mine ? "setup" : first();
    began = performance.now();
  }
  /** The first of a new set. Ones being done again have been seen already. */
  const together = () => s.help === "fade" && round === 0 && !s.redo.length;
  const first = () => (s.ask === "do" && (s.help === "turns" || together()) ? "turns" : "try");
  $effect(() => { const fresh = !over && (go?.round !== round || go.set !== set) && (phase !== "won" || go?.set !== set); if (fresh) untrack(begin); });

  const lit = $derived(go?.spot && phase !== "won" ? pieceOf(cube, go.spot.corner) : go?.spot ? [...pieceOf(cube, go.spot.corner), ...pieceOf(cube, go.spot.edge)] : s.topic === "f2l" && !s.moves && c ? c.find.flatMap((f) => pieceOf(cube, f)) : []);
  $effect(() => {
    if (!stage || moving) return;
    const shown = mine && c ? matters(cube, c) : cube;
    const [pointed, asks] = [phase === "turns" ? c?.solve[made] : undefined, go?.spot ? lit : []];
    const quiet = go?.spot && phase !== "won" ? [] : lit;
    untrack(() => {
      if (stage!.shown !== shown) stage!.set(shown, true);
      stage!.turnable = s.ask === "do" && !mine && phase !== "won" && !over;
      const side = go?.spot ? lookAt(pieceOf(cube, phase === "won" ? go.spot.edge : go.spot.corner)) : { under: false, round: 0 };
      stage!.front = !go?.spot;
      stage!.loose = Boolean(go?.spot) && phase !== "won";
      stage!.face(side.under || (s.topic === "cross" && phase === "won") ? "under" : "home", side.round);
      stage!.point(pointed);
      stage!.find(over ? [] : quiet);
      stage!.ask(over ? [] : asks);
    });
  });
  $effect(() => { if (cw && ch) stage?.size(cw, ch); });
  $effect(() => { const own = s.results.filter((r) => r.how === "own").length; const out = { round, own, helped: s.results.filter((r) => r.how !== "own" && r.how !== "together").length, done: over ? 1 : 0 }; untrack(() => ctx.publish(out)); });

  const SAID = { together: "done together", own: "on their own", hint: "with a hint", shown: "with the turns shown", missed: "missed it" };
  function win() {
    phase = "won";
    [good, note] = [true, helped === "shown" || helped === "together" ? "That's how it goes." : "That's it."];
    const how: Got["how"] = helped || "own";
    const secs = Math.round((performance.now() - began) / 100) / 10;
    const label = go!.spot ? `${pairName(go!.spot.corner)} pair` : c!.name;
    const got = [...s.results, { id: go!.spot ? `spot:${go!.round}` : c!.id, name: label, how, secs }];
    const tally = got.filter((g) => g.how === "own").length;
    const theirs = got.filter((g) => g.how !== "together").length;
    ctx.change({ results: got }, `${label}: ${s.ask === "do" ? SAID[how] : how === "own" ? "right first time" : how === "hint" ? "right second time" : "missed it"}, ${secs} s${got.length >= s.rounds ? `. That was the last: ${tally} of ${theirs} without help` : ""}`);
    if (got.length >= s.rounds && theirs && tally === theirs) stage?.celebrate();
  }
  /** Shown the turns, from where the case began. */
  function reveal() { helped = "shown"; cube = applyMoves(HOME, c!.setup); [made, note, phase] = [0, mine ? "Undo what you turned first, so yours looks like this." : "", "turns"]; good = false; }
  async function follow() {
    const next = c!.solve[made];
    if (!stage || moving || !next) return;
    moving = true; note = "";
    await stage.turn(next, 420);
    after(next);
    moving = false;
  }
  function after(move: string) {
    cube = applyMove(cube, move);
    made++;
    if (made < c!.solve.length) return;
    if (helped !== "shown") helped = together() ? "together" : "shown";
    win();
  }
  function byHand(move: string) {
    if (phase === "try") { cube = applyMove(cube, move); note = ""; if (finished(cube, c!)) win(); return; }
    const next = c!.solve[made]!;
    const half = next === `${move[0]}2`;
    if (move === next) { note = ""; after(move); return; }
    moving = true;
    good = false;
    if (!half) note = notThat(next, cube);
    void stage!.turn(half ? move : inverse([move])[0]!, 240).then(() => { if (half) after(next); moving = false; });
  }
  async function round_(move: string) { if (!stage || moving) return; moving = true; await stage.turn(move, 320); cube = applyMove(cube, move); moving = false; }
  function tap(i: number) {
    if (!go?.spot || phase === "won") return;
    const [edge, corner] = [pieceOf(cube, go.spot.edge), pieceOf(cube, go.spot.corner)];
    if (edge.includes(i)) { win(); note = "That's its partner."; return; }
    if (corner.includes(i)) { good = false; note = "That's the corner itself. Look for an edge, a piece with two colours."; return; }
    good = false;
    if (helped) { helped = "missed"; win(); note = "It was this one."; good = false; return; }
    helped = "hint";
    note = `Not that one. It has ${pairName(go.spot.corner)} on it, and nothing else.`;
  }
  function name(id: string) {
    if (phase === "won") return;
    picked = id;
    if (id !== c!.sort) helped = "missed";
    win();
    [good, note] = [id === c!.sort, id === c!.sort ? "That's right." : "Not quite. It's this:"];
  }
  function on() {
    if (over && phase !== "won") return;
    if (phase === "won") { if (over) go = undefined; phase = "try"; return; }
    if (phase === "setup") { phase = first(); began = performance.now(); return; }
    if (phase === "turns") void follow();
    else if (mine) win();
  }
  const again = (redo: string[]) => { phase = "try"; go = undefined; ctx.change({ results: [], redo, seed: s.seed + 1 }, redo.length ? "Practising the ones they needed help with" : "Started a new set"); };
  const swap = () => { phase = "try"; go = undefined; ctx.change({ on: mine ? "screen" : "mine", results: [] }, mine ? "Switched to the cube on screen" : "Switched to their own cube"); };

  onMount(() => mountStage(canvas, { onturn: byHand, ontap: tap }, (x) => { x.size(cw, ch); stage = x; }, () => (dead = true)));
  function keydown(e: KeyboardEvent) { if (keyed(e, root) !== "on") return; e.preventDefault(); if (e.key === " ") e.stopPropagation(); if (!e.repeat) on(); }

  const heading = $derived(!c ? "" : go?.spot ? (phase === "won" ? `The ${pairName(go.spot.corner)} pair` : "Where's this corner's partner?")
    : s.ask === "name" ? (phase === "won" ? c.name : s.topic === "yellowCross" ? "What shape is the yellow cross in?" : "Which one is this?")
    : phase === "setup" ? "Set yours up" : phase === "won" ? c.name : phase === "turns" && c.solve[made] ? sayOn(c.solve[made]!, cube) : c.name);
  const body = $derived(!c || go?.spot && phase === "won" ? "" : go?.spot ? "Tap the edge that goes in with it. Drag to look round the cube."
    : phase === "setup" ? (round ? "From where the last one left it, yellow up and green facing you." : `Start with ${/^(f2l|yellowCross)$/.test(s.topic) && !s.moves ? "the first two layers done" : s.topic === "cross" && !s.moves ? "the white cross done" : "a solved cube"}, yellow up and green facing you.`)
    : s.ask === "name" && phase !== "won" ? "Look before you pick. No need to solve it."
    : phase === "won" || hint ? c.tip
    : phase === "turns" ? (together() ? "This first one we do together." : "")
    : s.topic === "f2l" && !s.moves ? "Put the lit corner and edge in the gap at the front right." : s.topic === "cross" ? "Get the four white edges home, underneath." : s.topic === "yellowCross" ? "Get a yellow cross on top." : "Finish the cube with it.");
</script>

<svelte:window onkeydowncapture={keydown} />
<div class="cube-guide go" class:wide class:short={h < 400} bind:this={root} bind:clientWidth={w} bind:clientHeight={h}>
  <div class="picture"><div class="model" bind:clientWidth={cw} bind:clientHeight={ch}><canvas bind:this={canvas} aria-label="A 3D Rubik's Cube"></canvas></div>{#if dead}<p class="dead">This window can't draw in 3D.</p>{/if}</div>
  {#if s.ask === "do"}<div class="tools"><button class="tool" onclick={swap}>{mine ? "Use the one on screen" : "Use my cube"}</button></div>{/if}
  <div class="side">
    {#if over && phase !== "won"}
      <Score got={s.results} ask={s.ask} onagain={() => again([])} onredo={again} />
    {:else if c}
      <div class="words">
        <Rounds got={phase === "won" ? s.results.slice(0, -1) : s.results} of={s.rounds} {title} />
        {#key heading}<h3>{heading}</h3>{/key}
        {#if note}<p class="note" class:good>{note}</p>{/if}
        {#if body}<p>{body}</p>{/if}
      </div>
      {#if phase === "setup"}<Turns moves={c.setup} />
      {:else if phase === "turns"}<Turns moves={c.solve} {made} />{/if}
      {#if s.ask === "name"}
        <div class="picks">{#each choices as x (x.id)}<button class:right={phase === "won" && x.id === c.sort} class:wrong={phase === "won" && x.id === picked && x.id !== c.sort} disabled={phase === "won"} onclick={() => name(x.id)}>{x.name}</button>{/each}</div>
      {/if}
      {#if phase === "won"}<div class="ways"><button class="main" onclick={on}>{over ? "See how it went" : "Next one"}<kbd>space</kbd></button></div>
      {:else if phase === "setup"}<div class="ways"><button class="main" onclick={on}>It looks like this<kbd>space</kbd></button></div>
      {:else if phase === "turns"}<div class="ways"><button class="main" onclick={on}>{mine ? "I've done it" : "Make this turn"}<kbd>space</kbd></button></div>
      {:else if s.ask === "do"}
        <div class="ways">
          {#if mine}<button class="main" onclick={on}>Done, it's in place<kbd>space</kbd></button>{/if}
          <div class="ways row"><button class="plain" disabled={hint} onclick={() => { hint = true; helped ||= "hint"; }}>Hint</button><button class="plain" onclick={reveal}>Show the turns</button></div>
          {#if !mine}
            {#if s.topic === "cross"}<div class="ways row round"><button class="plain" onclick={() => round_("y'")}>Left side to front</button><button class="plain" onclick={() => round_("y")}>Right side to front</button></div>{/if}
            <div class="ways row small"><button class="quiet" onclick={() => { cube = applyMoves(HOME, c!.setup); note = ""; }}>Put it back to the start</button></div>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .picks { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .picks button { min-height: 46px; padding: 8px 10px; border: 0; border-radius: 12px; background: var(--exa-raised); color: var(--exa-text); box-shadow: inset 0 0 0 1px var(--exa-rule); font: 600 13.5px/1.25 var(--exa-f-ui); cursor: pointer; }
  .picks button:hover:not(:disabled) { background: var(--exa-hover); }
  .picks button:disabled { cursor: default; color: var(--exa-muted); }
  .picks .right:disabled { color: var(--exa-ok); box-shadow: inset 0 0 0 2px var(--exa-ok); }
  .picks .wrong:disabled { color: var(--exa-warn); box-shadow: inset 0 0 0 2px var(--exa-warn); }
</style>
