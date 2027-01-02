<script lang="ts">
  import { stagesOf, type Method } from "../model/learn.ts";

  /** Where they are: the method's stage, how many of its pieces are in, and whether it's being shown, done together, done with hints or theirs to do. Or which part of a few. */
  interface Props { learning: boolean; method: Method; stage?: number | undefined; name?: string; over: boolean; at?: number; of?: number; phase?: 0 | 1 | 2 | 3; /** Pieces of this stage in place, out of how many. */ pieces?: { done: number; of: number } | undefined }
  let { learning, method, stage, name, over, at = 1, of = 1, phase, pieces }: Props = $props();
  const stages = $derived(stagesOf(method));
  const title = $derived(name ?? (stage ? stages[stage - 1] : ""));
  const PHASES = ["See how", "Together", "With hints", "Your turn"];
</script>

{#if learning}
  {#if title && !over}
    <div class="top">
      <span class="stage">{title}<em>{stages.indexOf(title) + 1} of {stages.length}</em>{#if pieces}<i role="img" aria-label="{pieces.done} of {pieces.of} in place">{#each { length: pieces.of } as _, i (i)}<b class:in={i < pieces.done}></b>{/each}</i>{/if}</span>
      {#if phase !== undefined}<ol aria-label="Now: {PHASES[phase]}">{#each PHASES as p, i (p)}<li class:past={i < phase} class:on={i === phase}>{p}</li>{/each}</ol>{/if}
    </div>
  {/if}
{:else if of > 1 && !over}
  <span class="stage">Part {at}<em>of {of}</em></span>
{/if}

<style>
  .top { margin-bottom: 9px; }
  .stage { display: flex; align-items: center; margin-bottom: 5px; font-size: 12.5px; font-weight: 600; color: var(--exa-accent); }
  .stage em { margin-left: 6px; font-style: normal; font-weight: 500; color: var(--exa-muted); }
  i { display: flex; gap: 4px; margin-left: auto; }
  i b { width: 9px; height: 9px; border-radius: 3px; background: var(--exa-grid); transition: background 0.3s var(--exa-ease); }
  .in { background: var(--exa-ok); }
  ol { list-style: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin: 0; padding: 0; }
  li { padding-top: 5px; border-top: 3px solid var(--exa-grid); font-size: 11.5px; line-height: 1.2; font-weight: 500; color: var(--exa-muted); transition: border-color 0.3s var(--exa-ease); }
  .past { border-color: color-mix(in srgb, var(--exa-accent) 40%, var(--exa-grid)); }
  .on { border-color: var(--exa-accent); color: var(--exa-text); font-weight: 650; }
  /* Little height: one line, with only the name of where they are. */
  :global(.short) .top { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  :global(.short) .stage { margin: 0; flex: none; gap: 10px; }
  :global(.short) .stage em { margin-left: -4px; }
  :global(.short) ol { display: flex; }
  :global(.short) li { border: 0; padding: 0; }
  :global(.short) li:not(.on) { display: none; }
</style>
