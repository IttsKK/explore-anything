<script lang="ts">
  import type { LessonSummary } from "@explore/protocol";
  import { slide } from "svelte/transition";
  import Glyph from "./Glyph.svelte";
  import type { HomeState } from "./home.svelte.ts";
  import LessonSet from "./LessonSet.svelte";

  /**
   * Lessons only glanced at, on any subject, folded into one row at the end until
   * you open it; open from the start when they're all there is. Rows in either
   * view: they're glances, not worth a picture each. Nothing here is deleted
   * unless you say so.
   */
  let { quick, home, narrow, folded = true }: { quick: LessonSummary[]; home: HomeState; narrow: boolean; folded?: boolean } = $props();
  let open = $state(false);
  const shown = $derived(open || !folded);
  const label = $derived(`${quick.length} quick look${quick.length === 1 ? "" : "s"}`);
</script>

<section class="fold" aria-label="Quick looks">
  <div class="bar">
    {#if folded}
      <button class="toggle" aria-expanded={open} onclick={() => (open = !open)}>
        <span class="chev" class:open><Glyph name="chevron" size={14} /></span>
        <span class="label">{label}</span>
        {#if !open}<span class="names">{quick.map((l) => l.title).join(", ")}</span>{/if}
      </button>
    {:else}
      <h2 class="label heading">{label}</h2>
    {/if}
    {#if shown}<button class="clear" onclick={() => home.confirmDeleteQuick(quick)}>Delete these</button>{/if}
  </div>
  {#if shown}
    <div class="set" transition:slide={{ duration: folded ? 220 : 0 }}><LessonSet lessons={quick} {home} {narrow} rows /></div>
  {/if}
</section>

<style>
  .fold { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .bar { display: flex; align-items: center; gap: 6px; min-height: 36px; }
  .toggle {
    flex: 1; min-width: 0; height: 36px; display: flex; align-items: center; gap: 8px; padding: 0 10px 0 6px; margin-left: -6px; border: 0; border-radius: 10px;
    background: none; font-size: 13px; font-weight: 650; color: var(--exa-muted); cursor: pointer; text-align: left; transition: background 0.15s, color 0.15s;
  }
  .toggle:hover { background: var(--exa-hover); color: var(--exa-text); }
  .toggle:focus-visible, .clear:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .label { flex: none; }
  .heading { flex: 1; margin: 0; font-size: 13px; font-weight: 650; color: var(--exa-muted); }
  .chev { display: grid; transition: transform 0.2s var(--exa-ease); }
  .chev.open { transform: rotate(90deg); }
  .names { flex: 1; min-width: 0; font-weight: 500; color: var(--exa-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .toggle:hover .names { color: var(--exa-muted); }
  .clear { flex: none; height: 30px; padding: 0 10px; border: 0; border-radius: 9px; background: none; font-size: 12.5px; font-weight: 650; color: var(--exa-muted); cursor: pointer; }
  .clear:hover { background: var(--exa-hover); color: var(--exa-warn); }
  .set { padding-bottom: 2px; }
  @media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
</style>
