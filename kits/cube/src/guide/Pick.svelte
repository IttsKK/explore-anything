<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Look } from "../model/looks.ts";
  import { say } from "../model/words.ts";
  import CubePic from "./CubePic.svelte";
  import Move from "./Move.svelte";

  /** What they see on their own cube, or which turns come next, picked from pictures. Turns they pick are made on the big one. */
  interface Props { /** Where they are. */ children: Snippet; title: string; look: Look; /** Picked already, and not it. */ wrong: string[]; helped: boolean; /** The turns being tried. */ trying: string; note: string; good: boolean; theirs: boolean; onpick(id: string): void; onhelp(): void; onteach(): void; ondone(): void }
  let { children, title, look, wrong, helped, trying, note, good, theirs, onpick, onhelp, onteach, ondone }: Props = $props();
</script>

<div class="words">
  {@render children()}
  {#key look.ask}<h3>{look.ask}</h3>{/key}
  {#if note}<p class:note={!good} class:good>{note}</p>{/if}
  {#if !note || good}<p>{helped ? look.hint : look.about ?? title}</p>{/if}
</div>
<div class="picks" class:turns={look.ways} style="--n: {(look.sights ?? look.ways ?? []).length}">
  {#each look.sights ?? [] as s (s.id)}
    <button disabled={wrong.includes(s.id)} onclick={() => onpick(s.id)}><i><CubePic cube={s.cube} /></i><span><b>{s.name}</b><em>{s.does}</em></span></button>
  {/each}
  {#each look.ways ?? [] as w (w.id)}
    <button class:trying={trying === w.id} disabled={wrong.includes(w.id) || Boolean(trying)} onclick={() => onpick(w.id)} aria-label={w.moves.map(say).join(", ")}>
      {#each w.moves as m, i (i)}<u><i><Move move={m} /></i><b class="num">{m.replace("'", "′")}</b></u>{/each}
    </button>
  {/each}
</div>
<div class="ways row small">
  <button class="quiet" disabled={Boolean(trying)} onclick={onhelp}>{helped ? "Tell me which" : "Help me see it"}</button>
  <button class="quiet" disabled={Boolean(trying)} onclick={onteach}>Watch how again</button>
  {#if theirs}<button class="quiet" disabled={Boolean(trying)} onclick={ondone}>I did this one</button>{/if}
</div>

<style>
  .picks { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 8px; }
  button { font-family: var(--exa-f-ui); }
  .picks button { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; padding: 8px 6px 10px; border: 0; border-radius: 14px; background: var(--exa-raised); color: var(--exa-text); box-shadow: inset 0 0 0 1px var(--exa-rule); cursor: pointer; text-align: center; transition: background 0.15s, opacity 0.2s, transform 0.12s; }
  .picks button:hover:not(:disabled) { background: var(--exa-hover); }
  .picks button:active:not(:disabled) { transform: scale(0.98); }
  .picks button:disabled:not(.trying) { opacity: 0.35; cursor: default; }
  .picks button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
  .picks .trying { box-shadow: inset 0 0 0 2px var(--exa-accent); }
  i { display: block; width: 74px; height: 84px; }
  span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  b { font-size: 13px; line-height: 1.25; font-weight: 650; text-wrap: balance; }
  em { font-style: normal; font-size: 12px; line-height: 1.3; color: var(--exa-muted); text-wrap: balance; }
  /* Turns read along a row. */
  .picks.turns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .picks.turns button { flex-direction: row; justify-content: center; gap: 12px; }
  u { --cell: var(--exa-grid); --moves: color-mix(in srgb, var(--exa-accent) 34%, var(--exa-raised)); --arrow: var(--exa-accent); display: grid; justify-items: center; gap: 4px; text-decoration: none; }
  u i { width: 28px; height: 28px; }
  u b { font-size: 13.5px; font-weight: 700; }
  /* Beside the cube there's height but not width, so pictures go two by two. */
  :global(.cube-guide.wide) .picks:not(.turns) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  :global(.cube-guide.short) .picks { gap: 6px; }
  :global(.cube-guide.short) .picks button { padding: 6px 5px; gap: 3px; }
  :global(.cube-guide.short) em { display: none; }
  :global(.cube-guide.short) .picks:not(.turns) i { width: 44px; height: 50px; }
  :global(.cube-guide.short) u i { width: 22px; height: 22px; }
  p.good { color: var(--exa-ok); font-weight: 600; }
</style>
