<script lang="ts">
  import { groups } from "../model/groups.ts";
  import type { Cube } from "../model/cube.ts";
  import { isWhole, say, sayOn } from "../model/words.ts";
  import Move from "./Move.svelte";

  /** Turns as a row of pictures with their letters, and the next one in words. Without `made`, just the pattern to follow. */
  interface Props { moves: string[]; made?: number; next?: string | undefined; over?: boolean; /** The cube the next one is made on. */ cube?: Cube }
  let { moves, made, next, over = false, cube }: Props = $props();
  const parts = $derived(groups(moves));
  let row = $state<HTMLDivElement>();
  $effect(() => {
    void [moves, made];
    const el = row?.querySelector<HTMLElement>(".on");
    if (row && el) row.scrollTo({ top: el.offsetTop - row.clientHeight / 2 + el.offsetHeight / 2, behavior: "smooth" });
  });
</script>

<div class="turn" class:over>
  {#if next && !over}<strong>{cube ? sayOn(next, cube) : say(next)}{#if isWhole(next)}<em>keep hold of all of it</em>{/if}</strong>{/if}
  <div class="row" bind:this={row}>
    {#each parts as g (g.start)}
      {@const size = g.moves.length}
      {@const past = made === undefined ? 0 : made - g.start}
      {@const round = Math.min(g.times - 1, Math.max(0, Math.floor(past / size)))}
      <div class="group" class:again={g.times > 1} class:few={size <= 8}>
        {#each g.moves as m, i (i)}
          <span class="tile" title={say(m)} class:past={made !== undefined && past > round * size + i} class:on={made !== undefined && !over && past === round * size + i}><i><Move move={m} /></i><b class="num">{m.replace("'", "′")}</b></span>
        {/each}
        {#if g.times > 1}<span class="times num">{made !== undefined && past >= 0 && past < size * g.times ? `${round + 1} of ${g.times}` : `× ${g.times}`}</span>{/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .turn { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
  .turn.over { opacity: 0.6; }
  strong { font-size: 16px; font-weight: 650; line-height: 1.3; }
  em { margin-left: 8px; font-style: normal; font-weight: 500; font-size: 13px; color: var(--exa-muted); }
  .row { position: relative; display: flex; flex-wrap: wrap; gap: 6px; max-height: 150px; overflow-y: auto; scrollbar-width: none; }
  .row::-webkit-scrollbar { display: none; }
  .group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .again { padding: 5px; margin: -1px 0; border-radius: 13px; box-shadow: inset 0 0 0 1.5px var(--exa-rule); }
  .times { padding: 0 6px 0 2px; font-size: 13px; font-weight: 650; color: var(--exa-accent); }
  /* The letter people write, and what it does. */
  .tile { --cell: var(--exa-grid); --moves: color-mix(in srgb, var(--exa-accent) 34%, var(--exa-raised)); --arrow: var(--exa-accent); display: grid; justify-items: center; gap: 5px; width: 46px; padding: 8px 0 4px; box-sizing: border-box; border-radius: 10px; background: var(--exa-raised); box-shadow: inset 0 0 0 1px var(--exa-rule); transition: background 0.2s, color 0.2s, opacity 0.2s; }
  .tile i { width: 28px; height: 28px; }
  .tile b { font-size: 14px; line-height: 1.2; font-weight: 700; color: var(--exa-text); }
  :global(.short) .row, :global(.short) .group { gap: 4px; }
  :global(.short) .tile { width: 35px; padding: 5px 0 3px; gap: 3px; }
  :global(.short) .few { flex-wrap: nowrap; min-width: 0; }
  :global(.short) .few .tile { flex: 0 1 35px; min-width: 0; }
  :global(.short) .tile i { width: 22px; height: 22px; }
  .past { opacity: 0.38; }
  .on { --cell: color-mix(in srgb, var(--exa-on-accent) 18%, transparent); --moves: color-mix(in srgb, var(--exa-on-accent) 45%, transparent); --arrow: var(--exa-on-accent); background: var(--exa-accent); box-shadow: none; }
  .on b { color: var(--exa-on-accent); }
</style>
