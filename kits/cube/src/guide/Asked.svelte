<script lang="ts">
  import { COLOUR, FACES, type Face } from "../model/cube.ts";
  import { RIM, TILE } from "../stage/palette.ts";
  import type { Asking } from "./asking.svelte.ts";

  /** One question about one square, or finding the square that's wrong. */
  interface Props { q: Asking; behind: boolean; ontell(f: Face): void; onflip(): void; onuse(): void; onscan(): void; onback(): void }
  let { q, behind, ontell, onflip, onuse, onscan, onback }: Props = $props();
  let more = $state(false);
  $effect(() => { void q.at; more = false; });
  const shown = $derived(more ? FACES : q.likely);
</script>

<div class="words" aria-live="polite">
  {#if q.at === undefined}
    <h3>{q.note ? "Does it match now?" : "Which square is wrong?"}</h3>
    {#if q.note}<p class="note good">{q.note}</p>{/if}
    <p>{q.how} Tap a square here that doesn't match.</p>
  {:else}
    {#key q.at}<h3>What colour is this square?</h3>{/key}
    {#if q.note}<p class="note" class:good={q.note.startsWith("Got")}>{q.note}</p>{/if}
    <p>The <b>{q.where}</b> square of the <b>{q.side}</b> side. {q.how}{!q.looking && q.left > 1 ? " Each answer helps settle the others." : ""}</p>
  {/if}
</div>
{#if q.at !== undefined}
  <div class="answers" class:all={more} style="--rim: {RIM}">
    {#each shown as f (f)}<button onclick={() => ontell(f)}><i style="background: {TILE[f]}"></i>{COLOUR[f]}</button>{/each}
  </div>
  <div class="ways row foot">
    <button class="plain back" onclick={onback}>Back</button>
    <button class="plain" onclick={onscan}>Scan again</button>
    {#if !more}<button class="plain" onclick={() => (more = true)}>Another colour</button>{/if}
  </div>
{:else}
  <div class="ways">
    <button class="plain" onclick={onflip}>Show the {behind ? "front" : "other side"}</button>
    <div class="ways row"><button class="plain back" onclick={onback}>Back</button><button class="plain" onclick={onscan}>Scan again</button></div>
    <button class="main" onclick={onuse}>It matches</button>
  </div>
{/if}

<style>
  .foot button { padding: 0 9px; font-size: 13px; }
  .answers { display: grid; grid-template-columns: repeat(auto-fit, minmax(80px, 1fr)); gap: 8px; }
  .answers button { display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 12px; border: 0; border-radius: 13px; background: var(--exa-raised); color: var(--exa-text); box-shadow: inset 0 0 0 1px var(--exa-rule); font: 600 14.5px var(--exa-f-ui); text-transform: capitalize; cursor: pointer; transition: background 0.15s, transform 0.12s; }
  .answers button:hover { background: var(--exa-hover); }
  .answers button:active { transform: scale(0.98); }
  .answers i { flex: none; width: 28px; height: 28px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--rim); }
  :global(.wide) .answers:not(.all) { grid-template-columns: 1fr; }
  :global(.wide) .answers:not(.all) button { height: 44px; }
  .answers.all { grid-template-columns: repeat(3, 1fr); }
  .answers.all button { height: 44px; font-size: 13.5px; gap: 8px; padding: 0 9px; }
  .answers.all i { width: 22px; height: 22px; border-radius: 7px; }
  :global(.short) .answers button { height: 40px; gap: 7px; padding: 0 8px; font-size: 13.5px; }
  :global(.short) .answers i { width: 22px; height: 22px; border-radius: 7px; }
</style>
