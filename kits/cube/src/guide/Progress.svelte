<script lang="ts">
  import { stagesOf, type Method } from "../model/learn.ts";

  /** Where they are: the method's stage and how many of its pieces are in. Or which part of a few. */
  interface Props { learning: boolean; method: Method; stage?: number | undefined; name?: string; over: boolean; at?: number; of?: number; /** Pieces of this stage in place, out of how many. */ pieces?: { done: number; of: number } | undefined }
  let { learning, method, stage, name, over, at = 1, of = 1, pieces }: Props = $props();
  const stages = $derived(stagesOf(method));
  const title = $derived(name ?? (stage ? stages[stage - 1] : ""));
</script>

{#if learning}
  {#if title && !over}
    <span class="stage">{title}{#if pieces}<i role="img" aria-label="{pieces.done} of {pieces.of} in place">{#each { length: pieces.of } as _, i (i)}<b class:in={i < pieces.done}></b>{/each}</i><em>{pieces.done} of {pieces.of} in</em>{/if}</span>
  {/if}
{:else if of > 1 && !over}
  <span class="stage">Part {at}<em>of {of}</em></span>
{/if}

<style>
  .stage { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 12.5px; line-height: 1.3; font-weight: 600; color: var(--exa-accent); }
  em { font-style: normal; font-weight: 500; color: var(--exa-muted); }
  i { display: flex; gap: 4px; margin-left: 2px; }
  i b { width: 9px; height: 9px; border-radius: 3px; background: var(--exa-grid); transition: background 0.3s var(--exa-ease); }
  .in { background: var(--exa-ok); }
  :global(.short) .stage { margin-bottom: 4px; }
</style>
