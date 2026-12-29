<script lang="ts">
  import type { Got } from "../model/drill.ts";

  /** How it went, one line for each sort of case. */
  let { got: all, ask, onagain, onredo }: { got: readonly Got[]; ask: "do" | "name" | "spot"; onagain(): void; onredo(ids: string[]): void } = $props();
  /** The one done together was never theirs to get right. */
  const got = $derived(all.filter((g) => g.how !== "together"));
  const own = $derived(got.filter((g) => g.how === "own").length);
  const names = $derived([...new Set(got.map((g) => g.name))]);
  const helped = $derived([...new Set(got.filter((g) => g.how !== "own" && !got.some((x, i) => x.id === g.id && x.how === "own" && i > got.indexOf(g))).map((g) => g.id))]);
  const quick = $derived(ask === "spot" ? [...got].filter((g) => g.how === "own").map((g) => g.secs).sort((a, b) => a - b) : []);
</script>

<div class="words">
  <h3>{!got.length ? "One done together" : own === got.length ? "All of them" : `${own} of ${got.length}`} {!got.length ? "" : ask === "do" ? "on your own" : "right first time"}</h3>
  {#if quick.length > 1}<p>{quick[quick.length >> 1]} seconds for a typical one.</p>{/if}
  {#if ask !== "spot"}
    <ul>{#each names as name (name)}{@const mine = got.filter((g) => g.name === name)}<li><span>{name}</span><b class="num">{mine.filter((g) => g.how === "own").length}/{mine.length}</b></li>{/each}</ul>
  {/if}
</div>
<div class="ways">
  {#if helped.length && ask === "do"}<button class="main" onclick={() => onredo(helped)}>{helped.length === 1 ? "Practise the one you needed help with" : `Practise the ${helped.length} you needed help with`}</button>{/if}
  <button class={helped.length && ask === "do" ? "plain" : "main"} onclick={onagain}>New set</button>
</div>

<style>
  ul { list-style: none; margin: 8px 0 0; padding: 0; }
  li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; font-size: 14px; border-top: 1px solid var(--exa-rule); }
  li:first-child { border: 0; }
</style>
