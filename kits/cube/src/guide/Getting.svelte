<script lang="ts">
  import { COLOUR, FACES, problem, UNKNOWN, type Cube, type Face } from "../model/cube.ts";
  import { Evidence } from "../scan/evidence.ts";
  import Scanner, { type Seen } from "../scan/Scanner.svelte";
  import type { Tape } from "../scan/tape.svelte.ts";
  import { RIM, TILE } from "../stage/palette.ts";
  import type { Stage } from "../stage/stage.ts";
  import Asked from "./Asked.svelte";
  import { Asking } from "./asking.svelte.ts";
  import { Painting } from "./painting.svelte.ts";
  import Sides from "./Sides.svelte";
  import Turning from "./Turning.svelte";

  /**
   * Getting the learner's own cube: from the camera, with a question or two about squares it couldn't
   * see, or a practice one, or its colours put in by hand where there's no camera.
   */
  interface Props {
    /** ask: which cube. scan: the camera. square: settling single squares. paint: by hand. */
    mode: "ask" | "scan" | "square" | "paint" | "go";
    stage: Stage | undefined;
    tape: Tape;
    hold: { top: Face; front: Face };
    /** There's something to undo, so it should start mixed up. */
    mixed: boolean;
    /** A stage they know, to have done before it's shown. */
    first: string;
    /** There's a cube to go back to. */
    begun: boolean;
    onuse(cube: Cube, how: string, evidence?: Evidence): void;
    onpractice(): void;
    onleave(): void;
  }
  let { mode = $bindable(), stage, tape, hold, mixed, first, begun, onuse, onpractice, onleave }: Props = $props();
  const p = new Painting();
  const q = new Asking();
  let trouble = $state<"none" | "denied" | "busy" | undefined>();
  let seen = $state.raw<Seen | undefined>();
  let behind = $state(false);
  let scanner = $state<ReturnType<typeof Scanner> | undefined>();
  /** It's been at it a while, so there's another way on offer. */
  let slow = $state(false);
  $effect(() => {
    if (mode !== "scan") return;
    slow = false;
    const wait = setTimeout(() => (slow = true), 25_000);
    return () => clearTimeout(wait);
  });
  const wrong = $derived(mode === "paint" ? problem(p.cube) : undefined);
  const missing = $derived([...p.cube].filter((c) => c === "?").length);
  const FAIL = {
    none: "There's no camera here. Use a practice cube, or put your cube's colours in by hand.",
    denied:
      "__TAURI_INTERNALS__" in window
        ? "The camera is off for this app. Turn it on in System Settings, Privacy & Security, Camera, then try again."
        : "The camera is blocked. Allow it for this page in your browser, then try again.",
    busy: "Another app is using the camera. Close it and try again.",
  };

  const flip = (to = !behind) => { behind = to; stage?.face(to ? "back" : "home"); };
  export function scan(): void { trouble = undefined; seen = undefined; stage?.ask([]); flip(false); stage?.set(UNKNOWN); mode = "scan"; }
  /** They've seen that a square came out wrong. */
  export function fix(evidence: Evidence): void { mode = "square"; behind = false; q.start(stage, evidence, hold, true); }
  export function tap(i: number): void {
    if (!stage) return;
    if (mode === "paint") p.tap(stage, i);
    else if (mode === "square" && q.looking) { behind = false; q.pick(stage, i); }
  }
  const leave = () => { stage?.ask([]); flip(false); mode = "ask"; if (begun) onleave(); };
  const paint = () => { mode = "paint"; p.start(stage); flip(false); };
  const use = (cube: Cube, how: string, evidence?: Evidence) => { stage?.ask([]); flip(false); onuse(cube, how, evidence); };
  function tell(f: Face) {
    if (q.tell(stage, f)) use(q.evidence!.cube, "Scanned their cube", q.evidence!);
  }
</script>

{#if mode === "scan"}
  <div class="camera-place">
    <div class="leave">
      <button class="tool" onclick={leave}>Back</button>
      {#if Object.keys(seen?.sides ?? {}).length}<button class="tool" onclick={() => scanner?.restart()}>Start again</button>{/if}
    </div>
    <Scanner bind:this={scanner} {tape} onsee={(s) => (seen = s)} onfail={(why) => { trouble = why; mode = "ask"; }} ondone={(reading, sure) => {
      const evidence = new Evidence(reading.squares, reading.clear);
      if (sure || !evidence.doubt.length) use(evidence.cube, "Scanned their cube", evidence);
      else { mode = "square"; q.start(stage, evidence, hold, false); }
    }} />
  </div>
{/if}
{#if mode !== "go"}
<div class="side">
  {#if mode === "ask"}
    <div class="words">
      <h3>{first ? `First, do ${first}` : mixed ? "Start with a mixed-up cube" : "Show it your cube"}</h3>
      <p>{trouble ? FAIL[trouble] : `${first ? "You know that part, so do it your own way and leave the rest mixed up. Then hold" : mixed ? "If yours is solved, turn it about 20 times first, any way you like. Then hold" : "Hold"} it up to the camera and turn it when it says. The picture stays on your device.`}</p>
    </div>
    <div class="ways">
      {#if trouble !== "none"}<button class="main" onclick={scan}>{trouble ? "Try the camera again" : "Scan my cube"}</button>{/if}
      <button class={trouble === "none" ? "main" : "plain"} onclick={onpractice}>Use a practice cube</button>
      <button class="quiet" onclick={paint}>No camera: put the colours in by hand</button>
    </div>
  {:else if mode === "scan"}
    <Sides sides={seen?.sides ?? {}} front={seen?.front} again={seen?.wish.do === "turn" ? seen.wish.again : undefined} />
    <div class="next">
      <div class="words" aria-live="polite">
        {#key seen?.words.title}<h3>{seen?.words.title ?? ""}</h3>{/key}
        <p>{seen?.words.more ?? ""}</p>
      </div>
      {#if seen?.wish.do === "turn"}<Turning sides={seen.sides} wish={seen.wish} />{/if}
    </div>
    <!-- Its place is kept from the start: the camera's picture mustn't change size while they're lining a cube up in it. -->
    <div class="ways" class:later={!slow}><button class="quiet" onclick={paint}>Taking a while? Put the colours in by hand</button></div>
  {:else if mode === "square"}
    <Asked {q} {behind} ontell={tell} onflip={() => flip()} onscan={scan} onback={() => { behind = false; if (!q.back(stage)) leave(); }} onuse={() => use(q.evidence!.cube, "Put a square of their scan right", q.evidence!)} />
  {:else}
    <div class="words">
      <h3>{missing ? "Put the colours in" : wrong ? "Something's off" : "That's a real cube"}</h3>
      <p>{missing ? `White on top, green facing you. Pick a colour, then tap its squares; tap again to clear one. ${missing} to go.` : wrong ? `${wrong}. Compare it with yours, then tap to fix.` : "Ready when you are."}</p>
    </div>
    <div class="paints" style="--rim: {RIM}" role="radiogroup" aria-label="Colour to paint with">
      {#each FACES as f (f)}<button role="radio" aria-checked={p.brush === f} aria-label={COLOUR[f]} class:on={p.brush === f} style="--c: {TILE[f]}" onclick={() => (p.brush = f)}></button>{/each}
    </div>
    <div class="ways">
      <button class="plain" onclick={() => flip()}>Show the {behind ? "front" : "other side"}</button>
      <div class="ways row"><button class="plain back" onclick={leave}>Back</button><button class="main" disabled={Boolean(wrong)} onclick={() => use(p.cube, "Put their cube's colours in")}>Use this cube</button></div>
    </div>
  {/if}
</div>
{/if}
