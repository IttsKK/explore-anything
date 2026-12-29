<script lang="ts">
  import { COLOUR, FACES, type Face } from "../model/cube.ts";
  import type { Seen } from "../scan/Scanner.svelte";
  import { RIM, TILE } from "../stage/palette.ts";
  import { mirror } from "./mirror.ts";

  /** The six sides, each filling in square by square as the camera reads it. */
  interface Props { sides: Seen["sides"]; front?: Face | undefined; /** The one to show again. */ again?: Face | undefined }
  let { sides, front, again }: Props = $props();
  const got = $derived(FACES.filter((f) => sides[f]?.done && f !== again).length);
</script>

<div class="sides" style="--rim: {RIM}" role="img" aria-label="{got} of 6 sides read">
  {#each FACES as f (f)}
    <div class:done={sides[f]?.done && again !== f} class:again={again === f} class:front={front === f} title={COLOUR[f]}>
      {#each [...mirror(sides[f]?.squares ?? `????${f}????`)] as c, i (i)}<i style="background: {TILE[c as Face]}" class:none={c === "?"} class:faint={!sides[f]}></i>{/each}
      {#if sides[f]?.done && again !== f}<svg viewBox="0 0 12 12"><path d="M2.8 6.3 5.1 8.6 9.3 3.9" /></svg>{/if}
    </div>
  {/each}
</div>

<style>
  .sides { display: grid; grid-template-columns: repeat(6, minmax(0, 46px)); gap: 9px; }
  .sides div { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; aspect-ratio: 1; padding: 3px; border-radius: 8px; background: var(--exa-raised); box-shadow: inset 0 0 0 1px var(--exa-rule); transition: box-shadow 0.25s var(--exa-ease); }
  .sides i { border-radius: 2.5px; transition: background 0.35s var(--exa-ease); box-shadow: inset 0 0 0 0.5px var(--rim); }
  .sides .none { background: var(--exa-grid) !important; box-shadow: none; }
  .sides .faint { opacity: 0.55; }
  .sides .done { box-shadow: 0 0 0 1.5px var(--exa-ok); }
  .sides .front:not(.done) { box-shadow: 0 0 0 2px var(--exa-accent); }
  .sides .again { box-shadow: 0 0 0 2px var(--exa-warn); }
  svg { position: absolute; right: -5px; bottom: -5px; width: 15px; height: 15px; padding: 1px; box-sizing: border-box; border-radius: 50%; background: var(--exa-ok); animation: pop 0.3s var(--exa-spring); }
  svg path { fill: none; stroke: var(--exa-stock); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  @keyframes pop { from { transform: scale(0); } }
  @media (prefers-reduced-motion: reduce) { svg { animation: none; } }
</style>
