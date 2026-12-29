<script lang="ts">
  import { FACES, type Face } from "../model/cube.ts";
  import type { Seen } from "../scan/Scanner.svelte";
  import { PLASTIC, TILE } from "../stage/palette.ts";
  import { mirror } from "./mirror.ts";

  /**
   * A small cube doing the turn to make next, over and over: the same way round as the learner sees
   * theirs in the camera picture, so they can copy it.
   */
  interface Props { sides: Seen["sides"]; wish: Extract<Seen["wish"], { do: "turn" }> }
  let { sides, wish }: Props = $props();
  const only = (f?: Face) => `????${f ?? "?"}????`;
  const across = $derived(FACES[(FACES.indexOf(wish.from) + 3) % 6]!);
  /** Top, left, bottom, right as the picture shows them. */
  const round = $derived(wish.round ?? []);
  const spin = $derived(["rotateX(-A)", "rotateY(A)", "rotateX(A)", "rotateY(-A)"][wish.way.edge]!.replace("A", wish.way.twice ? "180deg" : "90deg"));
  const PLACES = ["", "rotateY(-90deg)", "rotateY(90deg)", "rotateX(90deg)", "rotateX(-90deg)", "rotateY(180deg)"];
  const faces = $derived([mirror(wish.squares), only(round[1]), only(round[3]), only(round[0]), only(round[2]), sides[across]?.done ? only(across) : only(wish.way.twice ? across : undefined)]);
</script>

{#key `${wish.from}${wish.way.edge}${wish.way.twice}`}
  <div class="turning" class:twice={wish.way.twice} style="--plastic: {PLASTIC}" aria-hidden="true">
    <div class="view"><div class="cube" style="--to: {spin}">
      {#each faces as squares, f (f)}<div class="face" style="transform: {PLACES[f]} translateZ(calc(var(--w) / 2))">{#each [...squares] as c, i (i)}<i style="background: {TILE[c as Face]}" class:none={c === "?"}></i>{/each}</div>{/each}
    </div></div>
  </div>
{/key}

<style>
  /* It fades out and back in at the start, out here: fading the cube itself would squash it flat. */
  .turning { --w: 50px; --time: 2.4s; display: grid; place-items: center; width: 96px; height: 88px; perspective: 520px; animation: fade var(--time) infinite linear; }
  .turning.twice { --time: 3s; }
  :global(.wide) .turning { --w: 78px; width: 100%; height: 132px; }
  :global(.short.wide) .turning { --w: 50px; height: 88px; }
  .view { transform: rotateX(-24deg) rotateY(-26deg); transform-style: preserve-3d; }
  .cube { position: relative; width: var(--w); height: var(--w); transform-style: preserve-3d; animation: turn var(--time) infinite var(--exa-ease); }
  .face { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 5%; padding: 5%; box-sizing: border-box; border-radius: 9%; background: var(--plastic); backface-visibility: hidden; }
  .face i { border-radius: 18%; }
  .face .none { opacity: 0.32; }
  @keyframes turn { 0%, 20% { transform: none; } 66%, 100% { transform: var(--to); } }
  @keyframes fade { 0%, 100% { opacity: 0; } 6%, 93% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .turning, .cube { animation: none; } }
</style>
