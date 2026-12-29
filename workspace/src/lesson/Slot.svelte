<script lang="ts">
  import type { ScopeModel } from "@explore/engine";
  import type { Scope } from "@explore/protocol";
  import type { Message } from "../runtime/message.ts";
  import type { Sizer } from "./present.ts";
  import RichText from "./RichText.svelte";

  /**
   * The one reserved line under a step: feedback on an answer, a met goal or
   * a live note. Every version it could show is laid out unseen in the same
   * cell, so it's always as tall as its longest and nothing below it moves.
   */
  interface Props {
    shown: (Message | Sizer) | undefined;
    sizers: Sizer[];
    scope: Scope;
    model: ScopeModel;
  }
  let { shown, sizers, scope, model }: Props = $props();
  const tone = $derived(shown && "tone" in shown ? shown.tone : undefined);
</script>

{#if sizers.length}
  <div class="stack" data-slot>
    {#each sizers as s, i (i)}
      <div class="callout sizer" aria-hidden="true"><RichText text={s.text} {scope} {model} tag={s.tag} /></div>
    {/each}
    <div class="callout {tone ?? ''}" class:empty={!shown} aria-live="polite">
      {#if shown}<RichText text={shown.text} {scope} {model} tag={shown.tag} />{/if}
    </div>
  </div>
{/if}

<style>
  .stack { display: grid; }
  .stack > * { grid-area: 1 / 1; }
  .sizer { visibility: hidden; }
  .callout {
    border-radius: 12px; padding: 10px 12px; font-size: 13.5px; line-height: 1.5; background: var(--exa-stock); color: var(--exa-body, var(--exa-muted));
    transition: background 0.3s, color 0.3s, opacity 0.25s;
  }
  .callout.empty { opacity: 0; }
  .callout.ok { background: var(--exa-ok-soft); --tag: var(--exa-ok); }
  .callout.warn { background: var(--exa-warn-soft); --tag: var(--exa-warn); }
</style>
