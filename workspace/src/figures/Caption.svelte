<script lang="ts">
  import Flag from "../lesson/Flag.svelte";
  import { samplesFor } from "../lesson/present.ts";
  import Simplified from "../lesson/Simplified.svelte";
  import RichText from "../lesson/RichText.svelte";
  import { enter } from "../runtime/navigation.ts";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";

  /** The words under a figure, textbook style, and the way on to the next one where reading ends. */
  let { rt }: { rt: WorkspaceRuntime } = $props();
  const step = $derived(rt.builtFor ? rt.workspace.steps[rt.builtFor] : undefined);
  const samples = $derived(step ? samplesFor(step, rt.entry, rt.model) : []);
  const next = $derived.by(() => {
    const { plan, steps } = rt.workspace;
    const to = plan[plan.findIndex((p) => p.id === rt.builtFor) + 1];
    return rt.builtFor && to && to.id in steps ? to : undefined;
  });
</script>

<div class="caption" aria-live="polite">
  {#if step}
    {#key `${step.id}:${step.revision}`}
      <div class="text" style:--from="{rt.direction * 12}px"><RichText text={step.text} scope={rt.shown} model={rt.model} {samples} /></div>
      {#if next}
        <button class="next" onclick={() => enter(rt, next.id)} aria-label="Next: {next.title}">
          <span><b>Next</b> {next.title}</span>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
      {/if}
      {#if step.simplified}<div class="left-out"><Simplified text={step.simplified} /></div>{/if}
      {#if !rt.host.guest}<Flag onflag={(note) => rt.flag(note)} />{/if}
    {/key}
  {:else}
    <div class="writing"><span class="spin" aria-hidden="true"></span>Drawing…</div>
  {/if}
</div>

<style>
  .caption { display: flex; flex-wrap: wrap; align-items: flex-end; column-gap: 16px; padding: 0 4px; min-width: 0; }
  .text { flex: 1 1 320px; min-width: 0; max-width: 96ch; font-size: 14px; line-height: 1.5; color: var(--exa-body); animation: rise 0.4s var(--exa-ease-out); }
  /* Under both, with the line to itself: the words above keep their width. */
  .left-out { flex: 1 1 60%; min-width: 0; order: 1; align-self: flex-start; }
  .text:has(+ .left-out) { flex-basis: 100%; }
  .left-out :global(p) { margin: 5px 0 0; }
  .left-out ~ :global(.flag) { order: 2; }
  .next {
    flex: 0 1 auto; align-self: center; margin-left: auto; min-width: 0; max-width: 300px; min-height: 36px; padding: 6px 12px 6px 14px; display: flex; align-items: center; gap: 8px; border: 0; border-radius: 10px;
    font: inherit; font-size: 13.5px; color: var(--exa-accent); background: var(--exa-accent-soft); cursor: pointer; transition: filter 0.15s;
  }
  /* A title cut short can say the opposite ("voices don't" → "voices do…"): it takes a second line instead. */
  .next span { text-align: left; line-height: 1.25; text-wrap: balance; }
  .next b { font-weight: 700; margin-right: 4px; }
  .next svg { flex: none; transition: transform 0.2s var(--exa-ease-out); }
  .next:hover svg { transform: translateX(3px); }
  .next:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
  .next ~ :global(.flag:not(:has(form))) { margin: 0; align-self: center; padding-top: 0; min-height: 0; }
  /* Small, at the caption's end; it takes the whole line once it opens for a note. */
  .caption :global(.flag) { margin-left: auto; padding-top: 2px; min-height: 22px; }
  .caption :global(.flag:has(form)) { flex-basis: 100%; padding-top: 6px; }
  .writing { display: flex; align-items: center; gap: 8px; color: var(--exa-muted); font-size: 13px; min-height: 22px; }
  .spin { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--exa-accent-soft); border-top-color: var(--exa-accent); animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes rise { from { opacity: 0; transform: translate(var(--from, 0), 4px); } }
  @media (prefers-reduced-motion: reduce) { .text, .spin { animation: none; } .next svg { transition: none; } }
</style>
