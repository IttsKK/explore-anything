<script lang="ts">
  import type { Snippet } from "svelte";
  import Preview from "./Preview.svelte";

  /**
   * A lesson window on the studio's stage, with its title and what to do with it. The window
   * is a real desktop size, scaled to fit; on a narrow screen it's the narrow window size
   * instead, so the lesson lays out as it would there rather than shrinking to nothing.
   */
  let {
    page,
    title,
    eyebrow,
    detail,
    actions,
    empty = "Nothing to show.",
  }: { page: string; title: string; eyebrow?: Snippet; detail?: Snippet; actions?: Snippet; empty?: string } = $props();

  let frame = $state<HTMLIFrameElement>();
  let boxW = $state(0);
  const narrow = $derived(boxW > 0 && boxW < 620);
  const [w, h] = $derived(narrow ? [420, 720] : [880, 620]);
</script>

<section class="stage" bind:clientWidth={boxW}>
  <header>
    <div class="head">
      {#if eyebrow}<div class="eyebrow">{@render eyebrow()}</div>{/if}
      <h2>{title}</h2>
      {#if detail}<div class="detail">{@render detail()}</div>{/if}
    </div>
    <div class="actions">
      {@render actions?.()}
      {#if page}
        <button class="plain" onclick={() => frame?.contentWindow?.location.reload()}>Restart</button>
        <a class="plain" href={page} target="_blank" rel="noreferrer">Open in tab ↗</a>
      {/if}
    </div>
  </header>
  <div class="window" style:--ratio="{w} / {h}">
    {#if page}
      <Preview src={page} width={w} height={h} bind:frame onpick={() => {}} oncancel={() => {}} />
    {:else}
      <p class="empty">{empty}</p>
    {/if}
  </div>
</section>

<style>
  .stage { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 14px; }
  header { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; }
  .head { min-width: 0; display: grid; gap: 4px; }
  .eyebrow { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--exa-muted); }
  h2 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.015em; line-height: 1.2; text-wrap: balance; }
  .detail { font-size: 13.5px; color: var(--exa-body); line-height: 1.45; max-width: 62ch; }
  .actions { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; }
  .window { flex: 1; min-height: 320px; display: flex; }
  .window :global(.box) { flex: 1; }
  .window :global(.zoom) { display: none; }
  .empty { margin: auto; color: var(--exa-muted); }
  .plain { padding: 6px 10px; border: 0; border-radius: 8px; background: none; color: var(--exa-accent); font: inherit; font-size: 13px; cursor: pointer; text-decoration: none; white-space: nowrap; }
  .plain:hover { background: var(--exa-accent-soft); }
  .plain:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 1px; }
  @media (max-width: 620px) {
    h2 { font-size: 19px; }
    .window { flex: none; min-height: 0; aspect-ratio: var(--ratio); max-height: 78vh; }
  }
</style>
